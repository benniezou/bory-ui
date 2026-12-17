<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { createAllocationRuleVersion } from '@/api/gad/expense/allocation-rule'
import {
  ALLOCATION_RULE_TYPE_OPTIONS,
  allocationRuleStatusLabel,
  type AllocationRuleVO
} from '@/types/gad/expense/allocation-rule'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 分摊规则升级新版本弹窗。
 *
 * - 仅已生效(ACTIVE)/已停用(INACTIVE)的规则可升级，后端取该规则编码的最大版本号+1，新建 DRAFT 记录并返回新 ID；
 * - 覆盖字段均为选填：留空表示沿用当前版本对应字段（后端仅采用非空值覆盖）；
 * - 生效/失效日期如填写须满足 失效日期≥生效日期；ruleConfig 如填写须为合法 JSON 且≤4000 字符。
 */
const props = defineProps<{
  modelValue: boolean
  record: AllocationRuleVO | null
  companyId: string
}>()

const emit = defineEmits<{
  'update:modelValue': [visible: boolean]
  done: []
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

interface VersionFormModel {
  ruleName: string
  ruleType: string
  sourceDomain: string
  expenseCategoryId: string
  allocationBasis: string
  ruleConfig: string
  effectiveFrom: string
  effectiveTo: string
  reason: string
}

const formRef = ref<FormInstance>()
const submitting = ref(false)

const form = reactive<VersionFormModel>({
  ruleName: '',
  ruleType: '',
  sourceDomain: '',
  expenseCategoryId: '',
  allocationBasis: '',
  ruleConfig: '',
  effectiveFrom: '',
  effectiveTo: '',
  reason: ''
})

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
  ruleName: [{ max: 128, message: '分摊规则名称不能超过 128 个字符', trigger: 'blur' }],
  sourceDomain: [{ max: 32, message: '适用来源业务域不能超过 32 个字符', trigger: 'blur' }],
  allocationBasis: [{ max: 32, message: '分摊依据不能超过 32 个字符', trigger: 'blur' }],
  ruleConfig: [{ validator: validateRuleConfig, trigger: 'blur' }],
  effectiveTo: [{ validator: validateEffectiveTo, trigger: 'change' }],
  reason: [{ max: 500, message: '变更原因不能超过 500 个字符', trigger: 'blur' }]
}

watch(
  () => [props.modelValue, props.record] as const,
  async ([isVisible]: [boolean, AllocationRuleVO | null]) => {
    if (!isVisible) return
    const current = props.record
    Object.assign(form, {
      ruleName: current?.ruleName ?? '',
      ruleType: current?.ruleType ?? '',
      sourceDomain: current?.sourceDomain ?? '',
      expenseCategoryId: current?.expenseCategoryId ?? '',
      allocationBasis: current?.allocationBasis ?? '',
      ruleConfig: current?.ruleConfig ?? '',
      effectiveFrom: current?.effectiveFrom ?? '',
      effectiveTo: current?.effectiveTo ?? '',
      reason: ''
    })
    await nextTick()
    formRef.value?.clearValidate()
  },
  { immediate: true }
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
  if (!props.record) {
    ElMessage.warning('缺少分摊规则记录')
    return
  }
  if (props.companyId === '') {
    ElMessage.warning('缺少公司上下文，无法升级版本')
    return
  }
  submitting.value = true
  try {
    const newId = await createAllocationRuleVersion({
      id: props.record.id,
      companyId: props.companyId,
      ruleName: form.ruleName.trim() || null,
      ruleType: form.ruleType || null,
      sourceDomain: form.sourceDomain.trim() || null,
      expenseCategoryId: form.expenseCategoryId.trim() || null,
      allocationBasis: form.allocationBasis.trim() || null,
      ruleConfig: form.ruleConfig.trim() || null,
      effectiveFrom: form.effectiveFrom.trim() || null,
      effectiveTo: form.effectiveTo.trim() || null,
      reason: form.reason.trim() || null
    })
    ElMessage.success(`新版本草稿已生成（ID：${newId}），请前往列表编辑并生效`)
    emit('done')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '升级分摊规则版本失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-dialog
    v-model="visible"
    title="升级分摊规则版本"
    width="680px"
    append-to-body
    :close-on-click-modal="false"
  >
    <el-alert
      type="info"
      :closable="false"
      show-icon
      class="version-dialog__alert"
      title="升级会复制当前规则并生成版本号+1 的草稿(DRAFT)记录，旧版本保留不变；以下字段留空表示沿用当前版本对应值。"
    />
    <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
      <el-form-item label="规则编码">
        <el-input :model-value="record?.ruleCode ?? ''" disabled />
      </el-form-item>
      <el-form-item label="当前版本 / 状态">
        <el-input
          :model-value="`v${record?.ruleVersion ?? 1} / ${allocationRuleStatusLabel(record?.ruleStatus)}`"
          disabled
        />
      </el-form-item>
      <el-form-item label="规则名称" prop="ruleName">
        <el-input v-model="form.ruleName" maxlength="128" placeholder="留空沿用当前值" />
      </el-form-item>
      <el-form-item label="规则类型">
        <el-select v-model="form.ruleType" clearable placeholder="留空沿用当前值" style="width: 240px">
          <el-option
            v-for="item in ALLOCATION_RULE_TYPE_OPTIONS"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="来源业务域" prop="sourceDomain">
        <el-input v-model="form.sourceDomain" maxlength="32" placeholder="留空沿用当前值" />
      </el-form-item>
      <el-form-item label="费用分类ID">
        <el-input
          v-model="form.expenseCategoryId"
          maxlength="19"
          placeholder="留空沿用当前值"
          style="width: 260px"
        />
      </el-form-item>
      <el-form-item label="分摊依据" prop="allocationBasis">
        <el-input v-model="form.allocationBasis" maxlength="32" placeholder="留空沿用当前值" />
      </el-form-item>
      <el-form-item label="生效日期">
        <el-date-picker
          v-model="form.effectiveFrom"
          type="date"
          value-format="YYYY-MM-DD"
          placeholder="留空沿用当前值"
          style="width: 220px"
        />
      </el-form-item>
      <el-form-item label="失效日期" prop="effectiveTo">
        <el-date-picker
          v-model="form.effectiveTo"
          type="date"
          value-format="YYYY-MM-DD"
          placeholder="留空沿用当前值"
          style="width: 220px"
        />
      </el-form-item>
      <el-form-item label="规则配置" prop="ruleConfig">
        <el-input
          v-model="form.ruleConfig"
          type="textarea"
          :rows="4"
          maxlength="4000"
          show-word-limit
          placeholder="留空沿用当前值；填写须为合法 JSON"
        />
      </el-form-item>
      <el-form-item label="变更原因" prop="reason">
        <el-input
          v-model="form.reason"
          type="textarea"
          :rows="2"
          maxlength="500"
          show-word-limit
          placeholder="选填，最多 500 字符"
        />
      </el-form-item>
    </el-form>
    <template #footer>
      <div class="version-dialog__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">生成新版本</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.version-dialog__alert {
  margin-bottom: 12px;
}

.version-dialog__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
