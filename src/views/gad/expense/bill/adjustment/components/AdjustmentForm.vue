<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  createExpenseAdjustment,
  getExpenseAdjustment,
  updateExpenseAdjustment
} from '@/api/gad/expense/adjustment'
import {
  ADJUSTMENT_TYPE_OPTIONS,
  adjustmentStatusLabel,
  type ExpenseAdjustmentVO
} from '@/types/gad/expense/adjustment'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 费用调整单新增 / 编辑抽屉。
 *
 * - 调整单号由系统发号（GAD-EADJ），不提交 adjustmentNo/adjustmentStatus；
 * - originalExpenseId 必填同公司且状态为 CONFIRMED/POSTED/CLOSED 的原费用单，创建后不可变更；
 * - adjustmentType 限 REVERSAL/INCREASE/DECREASE/CORRECTION；
 *   CORRECTION 调整金额≥0，其余类型必须>0，最多 6 位小数；
 * - currencyCode 必填 3 位字母且需与原费用单币种一致；adjustmentDate、adjustmentReason（≤2000）必填；
 * - 编辑仅 DRAFT 可改，且原费用单不可变更。
 */
const props = defineProps<{
  modelValue: boolean
  mode: 'create' | 'edit'
  adjustmentId?: string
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
const title = computed(() => (isEdit.value ? '编辑费用调整单' : '新增费用调整单'))

interface AdjustmentFormModel {
  originalExpenseId: string
  adjustmentType: string
  adjustmentAmount: number | undefined
  currencyCode: string
  adjustmentDate: string
  adjustmentReason: string
  reason: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
const record = ref<ExpenseAdjustmentVO | null>(null)
let detailSeq = 0

const form = reactive<AdjustmentFormModel>({
  originalExpenseId: '',
  adjustmentType: 'REVERSAL',
  adjustmentAmount: undefined,
  currencyCode: '',
  adjustmentDate: '',
  adjustmentReason: '',
  reason: ''
})

const amountMin = computed(() => (form.adjustmentType === 'CORRECTION' ? 0 : 0.000001))

const amountHint = computed(() =>
  form.adjustmentType === 'CORRECTION'
    ? '更正类型调整金额允许为 0（≥0），最多 6 位小数'
    : '当前调整类型要求调整金额大于 0，最多 6 位小数'
)

function resetForm(): void {
  Object.assign(form, {
    originalExpenseId: '',
    adjustmentType: 'REVERSAL',
    adjustmentAmount: undefined,
    currencyCode: '',
    adjustmentDate: '',
    adjustmentReason: '',
    reason: ''
  })
  record.value = null
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function validateOriginalExpenseId(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback(new Error('请输入原费用单ID'))
    return
  }
  if (!/^\d+$/.test(text)) {
    callback(new Error('原费用单ID必须为数字'))
    return
  }
  callback()
}

function validateCurrency(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback(new Error('请输入调整币种'))
    return
  }
  if (!/^[A-Za-z]{3}$/.test(text)) {
    callback(new Error('调整币种必须为 3 位字母代码，如 CNY'))
    return
  }
  callback()
}

const rules: FormRules = {
  originalExpenseId: [{ validator: validateOriginalExpenseId, trigger: 'blur' }],
  adjustmentType: [{ required: true, message: '请选择调整类型', trigger: 'change' }],
  adjustmentAmount: [{ required: true, message: '请输入调整金额', trigger: 'blur' }],
  currencyCode: [{ validator: validateCurrency, trigger: 'blur' }],
  adjustmentDate: [{ required: true, message: '请选择调整日期', trigger: 'change' }],
  adjustmentReason: [
    { required: true, message: '请输入调整原因', trigger: 'blur' },
    { max: 2000, message: '调整原因不能超过 2000 个字符', trigger: 'blur' }
  ],
  reason: [{ max: 500, message: '变更原因不能超过 500 个字符', trigger: 'blur' }]
}

async function loadEditDetail(): Promise<void> {
  if (!props.adjustmentId) {
    throw new Error('编辑模式缺少费用调整单 ID')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getExpenseAdjustment(props.adjustmentId, props.companyId)
    if (seq !== detailSeq) return
    record.value = detail
    Object.assign(form, {
      originalExpenseId: detail.originalExpenseId ?? '',
      adjustmentType: detail.adjustmentType ?? 'REVERSAL',
      adjustmentAmount:
        detail.adjustmentAmount === null || detail.adjustmentAmount === undefined
          ? undefined
          : Number(detail.adjustmentAmount),
      currencyCode: detail.currencyCode ?? '',
      adjustmentDate: detail.adjustmentDate ?? '',
      adjustmentReason: detail.adjustmentReason ?? '',
      reason: ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '费用调整单详情加载失败'))
    visible.value = false
  } finally {
    if (seq === detailSeq) loading.value = false
  }
}

watch(
  () => [props.modelValue, props.mode, props.adjustmentId] as const,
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
  () => form.adjustmentType,
  () => {
    void nextTick(() => formRef.value?.clearValidate(['adjustmentAmount']))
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
    ElMessage.warning('缺少公司上下文，无法保存费用调整单')
    return
  }
  if (form.adjustmentAmount === undefined || form.adjustmentAmount === null) {
    ElMessage.warning('请输入调整金额')
    return
  }
  if (!Number.isFinite(form.adjustmentAmount)) {
    ElMessage.warning('调整金额格式不正确')
    return
  }
  if (form.adjustmentType === 'CORRECTION') {
    if (form.adjustmentAmount < 0) {
      ElMessage.warning('更正类型调整金额不能小于 0')
      return
    }
  } else if (form.adjustmentAmount <= 0) {
    ElMessage.warning('当前调整类型要求调整金额大于 0')
    return
  }
  const payload = {
    companyId: props.companyId,
    originalExpenseId: form.originalExpenseId.trim(),
    adjustmentType: form.adjustmentType,
    adjustmentReason: form.adjustmentReason.trim(),
    adjustmentAmount: form.adjustmentAmount,
    currencyCode: form.currencyCode.trim().toUpperCase(),
    adjustmentDate: form.adjustmentDate,
    reason: form.reason.trim() || null
  }
  submitting.value = true
  try {
    if (isEdit.value) {
      if (!props.adjustmentId) throw new Error('缺少费用调整单 ID')
      await updateExpenseAdjustment(props.adjustmentId, payload)
      ElMessage.success('费用调整单已更新')
    } else {
      const newId = await createExpenseAdjustment(payload)
      ElMessage.success(`费用调整单已创建（ID：${newId}），状态为草稿`)
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存费用调整单失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="title"
    size="640px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="adjustment-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="adjustment-form__alert"
        title="调整单号由系统发号（GAD-EADJ）；原费用单须同公司且状态为已确认/已过账/已关闭，创建后不可变更；调整币种必须与原费用单币种一致；已生效费用单金额不可直接修改，须通过本调整单处理。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
        <el-form-item label="原费用单ID" prop="originalExpenseId">
          <el-input
            v-model="form.originalExpenseId"
            :disabled="isEdit"
            maxlength="19"
            placeholder="请输入已确认/已过账/已关闭的原费用单数字ID"
            style="width: 320px"
          />
          <p v-if="isEdit" class="adjustment-form__hint">费用调整单原费用单不允许修改。</p>
        </el-form-item>

        <el-form-item label="调整类型" prop="adjustmentType">
          <el-select v-model="form.adjustmentType" placeholder="请选择调整类型" style="width: 220px">
            <el-option
              v-for="item in ADJUSTMENT_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="调整金额" prop="adjustmentAmount">
          <el-input-number
            v-model="form.adjustmentAmount"
            :min="amountMin"
            :precision="6"
            :controls="false"
            placeholder="请输入调整金额"
            style="width: 280px"
          />
          <p class="adjustment-form__hint">{{ amountHint }}</p>
        </el-form-item>

        <el-form-item label="调整币种" prop="currencyCode">
          <el-input
            v-model="form.currencyCode"
            maxlength="3"
            placeholder="3 位字母，如 CNY，需与原费用单币种一致"
            style="width: 280px"
          />
        </el-form-item>

        <el-form-item label="调整日期" prop="adjustmentDate">
          <el-date-picker
            v-model="form.adjustmentDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="请选择调整日期"
            style="width: 220px"
          />
        </el-form-item>

        <el-form-item label="调整原因" prop="adjustmentReason">
          <el-input
            v-model="form.adjustmentReason"
            type="textarea"
            :rows="4"
            maxlength="2000"
            show-word-limit
            placeholder="必填，最多 2000 字符"
          />
        </el-form-item>

        <el-form-item v-if="isEdit" label="当前状态">
          <el-input :model-value="adjustmentStatusLabel(record?.adjustmentStatus)" disabled />
          <p class="adjustment-form__hint">调整单状态请通过列表页「确认/过账/取消」操作维护。</p>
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
      <div class="adjustment-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '新增调整单' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.adjustment-form {
  padding: 0 12px;
}

.adjustment-form__alert {
  margin-bottom: 12px;
}

.adjustment-form__hint {
  margin: 4px 0 0;
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.adjustment-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
