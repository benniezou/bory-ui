<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  createAllocationRule,
  getAllocationRule,
  updateAllocationRule
} from '@/api/gad/expense/allocation-rule'
import {
  ALLOCATION_RULE_TYPE_OPTIONS,
  type AllocationRuleVO
} from '@/types/gad/expense/allocation-rule'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 费用分摊规则新增 / 编辑抽屉。
 *
 * - 新建：ruleCode 必填≤64、ruleName≤128、ruleType 必填、effectiveFrom 必填、effectiveTo≥effectiveFrom，
 *   ruleConfig 选填但须为合法 JSON 且≤4000 字符，ruleVersion 选填正整数默认 1，创建后状态为 DRAFT；
 * - 编辑：仅 DRAFT 可改，ruleCode 不可变更，ruleVersion 沿用当前版本。
 */
const props = defineProps<{
  modelValue: boolean
  mode: 'create' | 'edit'
  ruleId?: string
  companyId: string
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
  saved: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

const isEdit = computed(() => props.mode === 'edit')
const title = computed(() => (isEdit.value ? '编辑分摊规则' : '新增分摊规则'))

interface RuleFormModel {
  ruleCode: string
  ruleName: string
  ruleType: string
  sourceDomain: string
  expenseCategoryId: string
  allocationBasis: string
  ruleConfig: string
  effectiveFrom: string
  effectiveTo: string
  ruleVersion: number | undefined
  reason: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
const record = ref<AllocationRuleVO | null>(null)
let detailSeq = 0

const form = reactive<RuleFormModel>({
  ruleCode: '',
  ruleName: '',
  ruleType: 'FIXED_RATIO',
  sourceDomain: '',
  expenseCategoryId: '',
  allocationBasis: '',
  ruleConfig: '',
  effectiveFrom: '',
  effectiveTo: '',
  ruleVersion: 1,
  reason: ''
})

function resetForm(): void {
  Object.assign(form, {
    ruleCode: '',
    ruleName: '',
    ruleType: 'FIXED_RATIO',
    sourceDomain: '',
    expenseCategoryId: '',
    allocationBasis: '',
    ruleConfig: '',
    effectiveFrom: '',
    effectiveTo: '',
    ruleVersion: 1,
    reason: ''
  })
  record.value = null
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function validateRuleConfig(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback()
    return
  }
  if (text.length > 4000) {
    callback(new Error('分摊规则配置不能超过 4000 个字符'))
    return
  }
  try {
    const parsed: unknown = JSON.parse(text)
    if (parsed === null || typeof parsed !== 'object') {
      callback(new Error('分摊规则配置必须是合法的 JSON 对象或数组'))
      return
    }
  } catch {
    callback(new Error('分摊规则配置必须是合法的 JSON'))
    return
  }
  callback()
}

function validateEffectiveTo(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const end = (value ?? '').trim()
  const start = form.effectiveFrom.trim()
  if (end !== '' && start !== '' && end < start) {
    callback(new Error('失效日期不能早于生效日期'))
    return
  }
  callback()
}

const rules: FormRules = {
  ruleCode: [
    { required: true, message: '请输入分摊规则编码', trigger: 'blur' },
    { max: 64, message: '分摊规则编码不能超过 64 个字符', trigger: 'blur' }
  ],
  ruleName: [
    { required: true, message: '请输入分摊规则名称', trigger: 'blur' },
    { max: 128, message: '分摊规则名称不能超过 128 个字符', trigger: 'blur' }
  ],
  ruleType: [{ required: true, message: '请选择分摊规则类型', trigger: 'change' }],
  sourceDomain: [{ max: 32, message: '适用来源业务域不能超过 32 个字符', trigger: 'blur' }],
  allocationBasis: [{ max: 32, message: '分摊依据不能超过 32 个字符', trigger: 'blur' }],
  ruleConfig: [{ validator: validateRuleConfig, trigger: 'blur' }],
  effectiveFrom: [{ required: true, message: '请选择生效日期', trigger: 'change' }],
  effectiveTo: [{ validator: validateEffectiveTo, trigger: 'change' }]
}

async function loadEditDetail(): Promise<void> {
  if (!props.ruleId) {
    throw new Error('编辑模式缺少分摊规则 ID')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getAllocationRule(props.ruleId, props.companyId)
    if (seq !== detailSeq) return
    record.value = detail
    Object.assign(form, {
      ruleCode: detail.ruleCode ?? '',
      ruleName: detail.ruleName ?? '',
      ruleType: detail.ruleType ?? 'FIXED_RATIO',
      sourceDomain: detail.sourceDomain ?? '',
      expenseCategoryId: detail.expenseCategoryId ?? '',
      allocationBasis: detail.allocationBasis ?? '',
      ruleConfig: detail.ruleConfig ?? '',
      effectiveFrom: detail.effectiveFrom ?? '',
      effectiveTo: detail.effectiveTo ?? '',
      ruleVersion: detail.ruleVersion ?? 1,
      reason: ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '分摊规则详情加载失败'))
    visible.value = false
  } finally {
    if (seq === detailSeq) loading.value = false
  }
}

watch(
  () => [props.modelValue, props.mode, props.ruleId] as const,
  async ([isVisible, mode]: [boolean, 'create' | 'edit', string | undefined]) => {
    if (!isVisible) {
      detailSeq += 1
      loading.value = false
      return
    }
    resetForm()
    await nextTick()
    formRef.value?.clearValidate()
    if (mode === 'edit') {
      await loadEditDetail()
    }
  },
  { immediate: true }
)

watch(
  () => form.effectiveFrom,
  () => {
    void nextTick(() => formRef.value?.clearValidate(['effectiveTo']))
  }
)

async function submit(): Promise<void> {
  if (submitting.value) return
  const instance = formRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  if (props.companyId === '') {
    ElMessage.warning('缺少公司上下文，无法保存分摊规则')
    return
  }
  if (!isEdit.value) {
    if (form.ruleVersion !== undefined && form.ruleVersion !== null) {
      if (!Number.isInteger(form.ruleVersion) || form.ruleVersion <= 0) {
        ElMessage.warning('规则版本必须为正整数')
        return
      }
    }
  }
  const payload = {
    companyId: props.companyId,
    ruleCode: form.ruleCode.trim(),
    ruleName: form.ruleName.trim(),
    ruleType: form.ruleType,
    sourceDomain: form.sourceDomain.trim() || null,
    expenseCategoryId: form.expenseCategoryId.trim() || null,
    allocationBasis: form.allocationBasis.trim() || null,
    ruleConfig: form.ruleConfig.trim() || null,
    effectiveFrom: form.effectiveFrom,
    effectiveTo: form.effectiveTo.trim() || null,
    ruleVersion: isEdit.value ? (record.value?.ruleVersion ?? 1) : (form.ruleVersion ?? 1),
    reason: form.reason.trim() || null
  }
  submitting.value = true
  try {
    if (isEdit.value) {
      if (!props.ruleId) throw new Error('缺少分摊规则 ID')
      await updateAllocationRule(props.ruleId, payload)
      ElMessage.success('分摊规则已更新')
    } else {
      const newId = await createAllocationRule(payload)
      ElMessage.success(`分摊规则已创建（ID：${newId}），当前为草稿状态`)
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存分摊规则失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="title"
    size="680px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="rule-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="rule-form__alert"
        title="规则编码在同一公司同一版本下唯一；新建默认为草稿(DRAFT)，仅草稿允许编辑，生效后可通过「升级版本」复制出新版本草稿。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="规则编码" prop="ruleCode">
          <el-input
            v-model="form.ruleCode"
            :disabled="isEdit"
            maxlength="64"
            placeholder="如 ALLOC-PURCHASE-01"
          />
          <p v-if="isEdit" class="rule-form__hint">分摊规则编码创建后不允许修改。</p>
        </el-form-item>

        <el-form-item label="规则名称" prop="ruleName">
          <el-input v-model="form.ruleName" maxlength="128" placeholder="请输入规则名称" />
        </el-form-item>

        <el-form-item label="规则类型" prop="ruleType">
          <el-select v-model="form.ruleType" placeholder="请选择规则类型" style="width: 240px">
            <el-option
              v-for="item in ALLOCATION_RULE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
          <p class="rule-form__hint">
            固定比例/自定义按行比例或 ruleConfig.ratios 分摊；平均分摊自动均分；按数量/人数按分摊依据数值加权。
          </p>
        </el-form-item>

        <el-form-item label="来源业务域" prop="sourceDomain">
          <el-input
            v-model="form.sourceDomain"
            maxlength="32"
            placeholder="选填，如 PURCHASE / ADMIN / HR"
            style="width: 260px"
          />
        </el-form-item>

        <el-form-item label="费用分类ID" prop="expenseCategoryId">
          <el-input
            v-model="form.expenseCategoryId"
            maxlength="19"
            placeholder="选填，同公司费用分类数字ID"
            style="width: 260px"
          />
        </el-form-item>

        <el-form-item label="分摊依据" prop="allocationBasis">
          <el-input
            v-model="form.allocationBasis"
            maxlength="32"
            placeholder="选填，如 人员数 / 面积 / 营收"
          />
        </el-form-item>

        <el-form-item label="生效日期" prop="effectiveFrom">
          <el-date-picker
            v-model="form.effectiveFrom"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="请选择生效日期"
            style="width: 220px"
          />
        </el-form-item>

        <el-form-item label="失效日期" prop="effectiveTo">
          <el-date-picker
            v-model="form.effectiveTo"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="选填，留空表示长期有效"
            style="width: 220px"
          />
        </el-form-item>

        <el-form-item v-if="!isEdit" label="规则版本" prop="ruleVersion">
          <el-input-number
            v-model="form.ruleVersion"
            :min="1"
            :step="1"
            :precision="0"
            controls-position="right"
            style="width: 200px"
          />
          <p class="rule-form__hint">正整数，默认 1；同一公司下 (规则编码, 版本) 唯一。</p>
        </el-form-item>
        <el-form-item v-else label="规则版本">
          <el-input :model-value="`v${record?.ruleVersion ?? 1}`" disabled />
          <p class="rule-form__hint">编辑时规则版本保持不变。</p>
        </el-form-item>

        <el-form-item label="规则配置" prop="ruleConfig">
          <el-input
            v-model="form.ruleConfig"
            type="textarea"
            :rows="5"
            maxlength="4000"
            show-word-limit
            placeholder='选填 JSON，如 {"ratios":[0.4,0.6]}'
          />
          <p class="rule-form__hint">
            选填；如填写须为合法 JSON 且不超过 4000 字符；固定比例/自定义试算未逐行填写比例时，会按 ratios 数组回退。
          </p>
        </el-form-item>

        <el-form-item label="变更原因" prop="reason">
          <el-input
            v-model="form.reason"
            type="textarea"
            :rows="2"
            maxlength="500"
            show-word-limit
            placeholder="选填，记录本次变更原因"
          />
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <div class="rule-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '新增规则' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.rule-form {
  padding: 0 12px;
}

.rule-form__alert {
  margin-bottom: 12px;
}

.rule-form__hint {
  margin: 4px 0 0;
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.rule-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
