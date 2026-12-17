<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { createExpensePolicy, getExpensePolicy, updateExpensePolicy } from '@/api/gad/expense/policy'
import {
  expensePolicyStatusLabel,
  type ExpensePolicyVO
} from '@/types/gad/expense/policy'
import { YES_NO_FLAG_OPTIONS } from '@/types/gad/expense/category'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 费用政策新增 / 编辑抽屉。
 *
 * - 新建：policyCode≤64、policyName≤128、categoryId 选填同公司分类、sourceDomain≤32（后端转大写）、
 *   maxAmount 选填>0≤6 位小数、currencyCode 选填 3 位字母、requiresInvoice/requiresReview/allowOverBudget 仅 0/1（默认 0）、
 *   effectiveFrom 必填、effectiveTo 选填且≥effectiveFrom、policyVersion 选填正整数（默认 1）、policyDescription≤2000；
 *   新建固定为 DRAFT（不提交 status）；
 * - 编辑：仅 DRAFT 可改，policyCode 不可变更，必须携带当前 policyVersion 做版本校验，状态请走状态变更接口。
 */
const props = defineProps<{
  modelValue: boolean
  mode: 'create' | 'edit'
  policyId?: string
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
const title = computed(() => (isEdit.value ? '编辑费用政策' : '新增费用政策'))

interface PolicyFormModel {
  policyCode: string
  policyName: string
  categoryId: string
  sourceDomain: string
  maxAmount: number | undefined
  currencyCode: string
  requiresInvoice: number
  requiresReview: number
  allowOverBudget: number
  effectiveFrom: string
  effectiveTo: string
  policyVersion: number | undefined
  policyDescription: string
  reason: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
const record = ref<ExpensePolicyVO | null>(null)
let detailSeq = 0

const form = reactive<PolicyFormModel>({
  policyCode: '',
  policyName: '',
  categoryId: '',
  sourceDomain: '',
  maxAmount: undefined,
  currencyCode: '',
  requiresInvoice: 0,
  requiresReview: 0,
  allowOverBudget: 0,
  effectiveFrom: '',
  effectiveTo: '',
  policyVersion: 1,
  policyDescription: '',
  reason: ''
})

function resetForm(): void {
  Object.assign(form, {
    policyCode: '',
    policyName: '',
    categoryId: '',
    sourceDomain: '',
    maxAmount: undefined,
    currencyCode: '',
    requiresInvoice: 0,
    requiresReview: 0,
    allowOverBudget: 0,
    effectiveFrom: '',
    effectiveTo: '',
    policyVersion: 1,
    policyDescription: '',
    reason: ''
  })
  record.value = null
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function validateCurrency(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback()
    return
  }
  if (!/^[A-Za-z]{3}$/.test(text)) {
    callback(new Error('币种必须为 3 位字母代码，如 CNY'))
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
  if (end !== '' && form.effectiveFrom.trim() !== '' && end < form.effectiveFrom.trim()) {
    callback(new Error('失效日期不能早于生效日期'))
    return
  }
  callback()
}

const rules: FormRules = {
  policyCode: [
    { required: true, message: '请输入政策编码', trigger: 'blur' },
    { max: 64, message: '政策编码不能超过 64 个字符', trigger: 'blur' }
  ],
  policyName: [
    { required: true, message: '请输入政策名称', trigger: 'blur' },
    { max: 128, message: '政策名称不能超过 128 个字符', trigger: 'blur' }
  ],
  categoryId: [{ pattern: /^\d*$/, message: '费用分类ID必须为数字', trigger: 'blur' }],
  sourceDomain: [{ max: 32, message: '来源域不能超过 32 个字符', trigger: 'blur' }],
  currencyCode: [{ validator: validateCurrency, trigger: 'blur' }],
  effectiveFrom: [{ required: true, message: '请选择生效日期', trigger: 'change' }],
  effectiveTo: [{ validator: validateEffectiveTo, trigger: 'change' }],
  policyDescription: [{ max: 2000, message: '政策说明不能超过 2000 个字符', trigger: 'blur' }],
  reason: [{ max: 500, message: '变更原因不能超过 500 个字符', trigger: 'blur' }]
}

async function loadEditDetail(): Promise<void> {
  if (!props.policyId) {
    throw new Error('编辑模式缺少费用政策 ID')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getExpensePolicy(props.policyId, props.companyId)
    if (seq !== detailSeq) return
    record.value = detail
    Object.assign(form, {
      policyCode: detail.policyCode ?? '',
      policyName: detail.policyName ?? '',
      categoryId: detail.categoryId ?? '',
      sourceDomain: detail.sourceDomain ?? '',
      maxAmount:
        detail.maxAmount === null || detail.maxAmount === undefined
          ? undefined
          : Number(detail.maxAmount),
      currencyCode: detail.currencyCode ?? '',
      requiresInvoice: detail.requiresInvoice ?? 0,
      requiresReview: detail.requiresReview ?? 0,
      allowOverBudget: detail.allowOverBudget ?? 0,
      effectiveFrom: detail.effectiveFrom ?? '',
      effectiveTo: detail.effectiveTo ?? '',
      policyVersion: detail.policyVersion ?? 1,
      policyDescription: detail.policyDescription ?? '',
      reason: ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '费用政策详情加载失败'))
    visible.value = false
  } finally {
    if (seq === detailSeq) loading.value = false
  }
}

watch(
  () => [props.modelValue, props.mode, props.policyId] as const,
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
    ElMessage.warning('缺少公司上下文，无法保存费用政策')
    return
  }
  if (form.maxAmount !== undefined && form.maxAmount !== null) {
    if (!Number.isFinite(form.maxAmount) || form.maxAmount <= 0) {
      ElMessage.warning('金额上限必须大于 0')
      return
    }
  }
  const categoryId = form.categoryId.trim()
  if (categoryId !== '' && !/^\d+$/.test(categoryId)) {
    ElMessage.warning('费用分类ID必须为数字')
    return
  }
  if (form.effectiveTo !== '' && form.effectiveTo < form.effectiveFrom) {
    ElMessage.warning('失效日期不能早于生效日期')
    return
  }
  const version = isEdit.value
    ? record.value?.policyVersion ?? 1
    : form.policyVersion ?? 1
  if (!Number.isInteger(version) || version <= 0) {
    ElMessage.warning('政策版本必须为正整数')
    return
  }
  const payload = {
    companyId: props.companyId,
    policyCode: form.policyCode.trim(),
    policyName: form.policyName.trim(),
    categoryId: categoryId || null,
    sourceDomain: form.sourceDomain.trim() || null,
    maxAmount: form.maxAmount ?? null,
    currencyCode: form.currencyCode.trim().toUpperCase() || null,
    requiresInvoice: form.requiresInvoice,
    requiresReview: form.requiresReview,
    allowOverBudget: form.allowOverBudget,
    effectiveFrom: form.effectiveFrom,
    effectiveTo: form.effectiveTo || null,
    policyVersion: version,
    policyDescription: form.policyDescription.trim() || null,
    reason: form.reason.trim() || null
  }
  submitting.value = true
  try {
    if (isEdit.value) {
      if (!props.policyId) throw new Error('缺少费用政策 ID')
      await updateExpensePolicy(props.policyId, payload)
      ElMessage.success('费用政策已更新')
    } else {
      const newId = await createExpensePolicy(payload)
      ElMessage.success(`费用政策已创建（ID：${newId}），状态为草稿`)
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存费用政策失败'))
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
    <div v-loading="loading" class="policy-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="policy-form__alert"
        title="政策编码同公司+版本唯一且创建后不可修改；新建为草稿(DRAFT)，仅草稿可编辑，生效/停用请通过列表页状态变更；编辑需保持当前版本号；升级版本请使用列表页「升级版本」生成新草稿。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="政策编码" prop="policyCode">
          <el-input
            v-model="form.policyCode"
            :disabled="isEdit"
            maxlength="64"
            placeholder="如 TRAVEL_STD"
          />
          <p v-if="isEdit" class="policy-form__hint">费用政策编码创建后不允许修改。</p>
        </el-form-item>

        <el-form-item label="政策名称" prop="policyName">
          <el-input v-model="form.policyName" maxlength="128" placeholder="请输入政策名称" />
        </el-form-item>

        <el-form-item label="费用分类ID" prop="categoryId">
          <el-input
            v-model="form.categoryId"
            maxlength="19"
            placeholder="选填，同公司启用状态费用分类数字ID"
            style="width: 280px"
          />
        </el-form-item>

        <el-form-item label="来源域" prop="sourceDomain">
          <el-input
            v-model="form.sourceDomain"
            maxlength="32"
            placeholder="选填，如 GAD（提交时转为大写）"
            style="width: 280px"
          />
        </el-form-item>

        <el-form-item label="金额上限" prop="maxAmount">
          <el-input-number
            v-model="form.maxAmount"
            :min="0.000001"
            :precision="6"
            :controls="false"
            placeholder="选填，大于 0，最多 6 位小数"
            style="width: 280px"
          />
        </el-form-item>

        <el-form-item label="币种" prop="currencyCode">
          <el-input
            v-model="form.currencyCode"
            maxlength="3"
            placeholder="选填，3 位字母，如 CNY"
            style="width: 180px"
          />
        </el-form-item>

        <el-form-item label="要求发票" prop="requiresInvoice">
          <el-select v-model="form.requiresInvoice" style="width: 160px">
            <el-option
              v-for="item in YES_NO_FLAG_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="要求审核" prop="requiresReview">
          <el-select v-model="form.requiresReview" style="width: 160px">
            <el-option
              v-for="item in YES_NO_FLAG_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="允许超预算" prop="allowOverBudget">
          <el-select v-model="form.allowOverBudget" style="width: 160px">
            <el-option
              v-for="item in YES_NO_FLAG_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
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

        <el-form-item label="政策版本" prop="policyVersion">
          <el-input-number
            v-model="form.policyVersion"
            :disabled="isEdit"
            :min="1"
            :step="1"
            :precision="0"
            controls-position="right"
            style="width: 180px"
          />
          <p class="policy-form__hint">
            {{
              isEdit
                ? '编辑时携带当前政策版本号做版本校验，请通过「升级版本」生成新版本。'
                : '选填，正整数，默认 1；编码+版本同公司内唯一。'
            }}
          </p>
        </el-form-item>

        <el-form-item v-if="isEdit" label="当前状态">
          <el-input :model-value="expensePolicyStatusLabel(record?.policyStatus)" disabled />
          <p class="policy-form__hint">政策状态请通过列表页「生效/停用/启用」操作维护。</p>
        </el-form-item>

        <el-form-item label="政策说明" prop="policyDescription">
          <el-input
            v-model="form.policyDescription"
            type="textarea"
            :rows="4"
            maxlength="2000"
            show-word-limit
            placeholder="选填，最多 2000 字符"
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
    </div>

    <template #footer>
      <div class="policy-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '新增政策' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.policy-form {
  padding: 0 12px;
}

.policy-form__alert {
  margin-bottom: 12px;
}

.policy-form__hint {
  margin: 4px 0 0;
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.policy-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
