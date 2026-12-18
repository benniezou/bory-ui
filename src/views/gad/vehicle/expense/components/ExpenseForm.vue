<script setup lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import { createExpense, getExpense, updateExpense } from '@/api/gad/vehicle/expense'
import {
  EXPENSE_SOURCE_TYPE_OPTIONS,
  EXPENSE_TYPE_OPTIONS,
  type ExpenseSourceType,
  type ExpenseType
} from '@/types/gad/vehicle/expense'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

const props = defineProps<{
  modelValue: boolean
  mode: 'create' | 'edit'
  recordId?: string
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
const title = computed(() => (isEdit.value ? '编辑车辆费用' : '新增车辆费用'))

interface ExpenseFormModel {
  siteId: string
  vehicleId: string
  tripId: string
  expenseType: ExpenseType | ''
  expenseDate: string
  expenseDescription: string
  supplierId: string
  sourceType: ExpenseSourceType | ''
  sourceId: string
  amount: number | undefined
  taxAmount: number | undefined
  currencyCode: string
  costDepartmentId: string
  remark: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
let detailSeq = 0

const form = reactive<ExpenseFormModel>({
  siteId: '',
  vehicleId: '',
  tripId: '',
  expenseType: '',
  expenseDate: '',
  expenseDescription: '',
  supplierId: '',
  sourceType: '',
  sourceId: '',
  amount: undefined,
  taxAmount: undefined,
  currencyCode: 'CNY',
  costDepartmentId: '',
  remark: ''
})

function resetForm(): void {
  Object.assign(form, {
    siteId: '',
    vehicleId: '',
    tripId: '',
    expenseType: '' as ExpenseType | '',
    expenseDate: '',
    expenseDescription: '',
    supplierId: '',
    sourceType: '' as ExpenseSourceType | '',
    sourceId: '',
    amount: undefined,
    taxAmount: undefined,
    currencyCode: 'CNY',
    costDepartmentId: '',
    remark: ''
  })
}

function toNumberOrUndefined(value?: string | null): number | undefined {
  if (value === null || value === undefined || value.trim() === '') return undefined
  const parsed = Number(value)
  return Number.isNaN(parsed) ? undefined : parsed
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function positiveIdValidator(
  label: string,
  required: boolean
): (rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => void {
  return (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => {
    const text = (value ?? '').trim()
    if (text === '') {
      if (required) callback(new Error(`请输入${label}`))
      else callback()
      return
    }
    if (!/^[1-9]\d*$/.test(text)) {
      callback(new Error(`${label}必须为正整数`))
      return
    }
    callback()
  }
}

function amountValidator(
  _rule: unknown,
  value: number | undefined | null,
  callback: (error?: string | Error) => void
): void {
  if (value === undefined || value === null) {
    callback(new Error('请输入费用金额'))
    return
  }
  if (typeof value !== 'number' || Number.isNaN(value) || value <= 0) {
    callback(new Error('费用金额必须大于 0'))
    return
  }
  callback()
}

function taxAmountValidator(
  _rule: unknown,
  value: number | undefined | null,
  callback: (error?: string | Error) => void
): void {
  if (value === undefined || value === null) {
    callback()
    return
  }
  if (typeof value !== 'number' || Number.isNaN(value) || value < 0) {
    callback(new Error('税额不能为负数'))
    return
  }
  callback()
}

const rules: FormRules = {
  siteId: [{ validator: positiveIdValidator('站点ID', true), trigger: 'blur' }],
  vehicleId: [{ validator: positiveIdValidator('车辆ID', true), trigger: 'blur' }],
  tripId: [{ validator: positiveIdValidator('行程ID', false), trigger: 'blur' }],
  supplierId: [{ validator: positiveIdValidator('供应商ID', false), trigger: 'blur' }],
  sourceId: [{ validator: positiveIdValidator('来源业务ID', false), trigger: 'blur' }],
  costDepartmentId: [{ validator: positiveIdValidator('费用承担部门ID', false), trigger: 'blur' }],
  expenseType: [{ required: true, message: '请选择费用类型', trigger: 'change' }],
  expenseDate: [{ required: true, message: '请选择费用发生日期', trigger: 'change' }],
  expenseDescription: [
    { required: true, message: '请输入费用说明', trigger: 'blur' },
    { max: 1000, message: '费用说明不能超过 1000 个字符', trigger: 'blur' }
  ],
  amount: [{ validator: amountValidator, trigger: 'change' }],
  taxAmount: [{ validator: taxAmountValidator, trigger: 'change' }],
  currencyCode: [
    { required: true, message: '请输入币种', trigger: 'blur' },
    { max: 8, message: '币种不能超过 8 个字符', trigger: 'blur' }
  ],
  remark: [{ max: 1000, message: '备注不能超过 1000 个字符', trigger: 'blur' }]
}

async function loadEditDetail(): Promise<void> {
  if (!props.recordId) {
    throw new Error('编辑模式缺少车辆费用ID')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getExpense(props.recordId, props.companyId)
    if (seq !== detailSeq) return
    Object.assign(form, {
      siteId: detail.siteId ?? '',
      vehicleId: detail.vehicleId ?? '',
      tripId: detail.tripId ?? '',
      expenseType: (detail.expenseType || '') as ExpenseType | '',
      expenseDate: detail.expenseDate ?? '',
      expenseDescription: detail.expenseDescription ?? '',
      supplierId: detail.supplierId ?? '',
      sourceType: (detail.sourceType || '') as ExpenseSourceType | '',
      sourceId: detail.sourceId ?? '',
      amount: toNumberOrUndefined(detail.amount),
      taxAmount: toNumberOrUndefined(detail.taxAmount),
      currencyCode: detail.currencyCode ?? 'CNY',
      costDepartmentId: detail.costDepartmentId ?? '',
      remark: detail.remark ?? ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '车辆费用详情加载失败'))
    visible.value = false
  } finally {
    if (seq === detailSeq) loading.value = false
  }
}

watch(
  () => [props.modelValue, props.mode, props.recordId, props.companyId] as const,
  async (
    [isVisible, mode]: [boolean, 'create' | 'edit', string | undefined, string]
  ) => {
    if (!isVisible) {
      detailSeq += 1
      loading.value = false
      return
    }
    resetForm()
    await nextTick()
    formRef.value?.clearValidate()
    if (props.companyId.trim() === '') {
      ElMessage.warning('缺少公司信息，无法保存车辆费用')
      visible.value = false
      return
    }
    if (mode === 'edit') {
      await loadEditDetail()
    }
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
  if (!form.expenseType) {
    ElMessage.warning('请选择费用类型')
    return
  }
  if (form.expenseDate.trim() === '') {
    ElMessage.warning('请选择费用发生日期')
    return
  }
  if (form.expenseDescription.trim() === '') {
    ElMessage.warning('请输入费用说明')
    return
  }
  if (form.amount === undefined || form.amount <= 0) {
    ElMessage.warning('费用金额必须大于 0')
    return
  }
  if (form.taxAmount !== undefined && form.taxAmount < 0) {
    ElMessage.warning('税额不能为负数')
    return
  }
  if (form.currencyCode.trim() === '') {
    ElMessage.warning('请输入币种')
    return
  }
  submitting.value = true
  try {
    const payload = {
      companyId: props.companyId,
      siteId: form.siteId.trim(),
      vehicleId: form.vehicleId.trim(),
      tripId: form.tripId.trim() || null,
      expenseType: form.expenseType,
      expenseDate: form.expenseDate.trim(),
      expenseDescription: form.expenseDescription.trim(),
      supplierId: form.supplierId.trim() || null,
      sourceType: form.sourceType || null,
      sourceId: form.sourceId.trim() || null,
      amount: form.amount,
      taxAmount: form.taxAmount ?? null,
      currencyCode: form.currencyCode.trim(),
      costDepartmentId: form.costDepartmentId.trim() || null,
      remark: form.remark.trim() || null
    }
    if (isEdit.value) {
      if (!props.recordId) throw new Error('缺少车辆费用ID')
      await updateExpense(props.recordId, payload)
      ElMessage.success('车辆费用已更新')
    } else {
      await createExpense(payload)
      ElMessage.success('车辆费用已创建')
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存车辆费用失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="title"
    size="720px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="expense-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="expense-form__alert"
        title="新建车辆费用为草稿状态；仅草稿可修改与确认；确认后会生成 GAD-10 费用归集交接记录；车辆须为未报废车辆。"
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="130px">
        <el-form-item label="站点" prop="siteId">
          <GadRefInput v-model="form.siteId" kind="location" domain-code="OFFICE" :company-id="props.companyId" clearable placeholder="请选择站点" style="width: 260px" />
        </el-form-item>
        <el-form-item label="车辆ID" prop="vehicleId">
          <el-input v-model="form.vehicleId" maxlength="19" placeholder="数字车辆ID（未报废车辆）" style="width: 260px" />
        </el-form-item>
        <el-form-item label="行程ID" prop="tripId">
          <el-input v-model="form.tripId" maxlength="19" placeholder="选填，数字ID" style="width: 260px" />
        </el-form-item>
        <el-form-item label="费用类型" prop="expenseType">
          <el-select v-model="form.expenseType" placeholder="请选择" style="width: 240px">
            <el-option
              v-for="item in EXPENSE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="费用发生日期" prop="expenseDate">
          <el-date-picker
            v-model="form.expenseDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="选择费用发生日期"
            style="width: 240px"
          />
        </el-form-item>
        <el-form-item label="费用说明" prop="expenseDescription">
          <el-input
            v-model="form.expenseDescription"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="必填，最长 1000 字符"
          />
        </el-form-item>
        <el-form-item label="费用金额" prop="amount">
          <el-input-number
            v-model="form.amount"
            :min="0"
            :precision="2"
            :controls="false"
            placeholder="必填，须大于 0"
            style="width: 220px"
          />
        </el-form-item>
        <el-form-item label="税额" prop="taxAmount">
          <el-input-number
            v-model="form.taxAmount"
            :min="0"
            :precision="2"
            :controls="false"
            placeholder="选填，不能为负数"
            style="width: 220px"
          />
        </el-form-item>
        <el-form-item label="币种" prop="currencyCode">
          <el-input v-model="form.currencyCode" maxlength="8" placeholder="如 CNY" style="width: 160px" />
        </el-form-item>
        <el-form-item label="供应商ID" prop="supplierId">
          <el-input v-model="form.supplierId" maxlength="19" placeholder="选填，数字ID" style="width: 260px" />
        </el-form-item>
        <el-form-item label="来源类型" prop="sourceType">
          <el-select v-model="form.sourceType" clearable placeholder="选填" style="width: 240px">
            <el-option
              v-for="item in EXPENSE_SOURCE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="来源业务ID" prop="sourceId">
          <el-input v-model="form.sourceId" maxlength="19" placeholder="选填，数字ID" style="width: 260px" />
        </el-form-item>
        <el-form-item label="费用承担部门" prop="costDepartmentId">
          <GadRefInput v-model="form.costDepartmentId" kind="department" :company-id="props.companyId" clearable placeholder="请选择费用承担部门" style="width: 260px" />
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input
            v-model="form.remark"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>
    </div>

    <template #footer>
      <div class="expense-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{ isEdit ? '保存修改' : '新增车辆费用' }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.expense-form {
  padding: 0 12px;
}

.expense-form__alert {
  margin-bottom: 12px;
}

.expense-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
