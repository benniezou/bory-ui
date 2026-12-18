<script setup lang="ts">
import GadRefInput from '@/components/gad/common/GadRefInput.vue'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  createExpenseBill,
  createExpenseBillFromSource,
  getExpenseBill,
  updateExpenseBill
} from '@/api/gad/expense/bill'
import {
  EXPENSE_TYPE_OPTIONS,
  expenseBillStatusLabel,
  type ExpenseBillVO
} from '@/types/gad/expense/bill'
import { normalizeError } from '@/utils/gad/common/error-normalizer'

/**
 * 行政费用单新增 / 来源归集新增 / 编辑抽屉。
 *
 * - 费用单号由系统发号（GAD-EXP），不提交 expenseNo/expenseStatus；
 * - 必填：expenseTitle≤255、expenseType（DIRECT/ALLOCATED/ADJUSTMENT）、sourceDomain≤32、
 *   sourceBusinessType≤48、expenseCategoryId（同公司启用分类）、expenseDate、currencyCode（3 位字母）；
 * - 来源归集新增（fromSource）必须提供 sourceBusinessId；来源业务键（域名+类型+业务ID+明细ID）
 *   与 sourceEventId 同公司内不可重复登记；
 * - 金额：netAmount/taxAmount 留空按 0，含税金额自动=不含税+税额（后端强制相等），均≥0≤6 位小数；
 *   exchangeRate 选填>0≤10 位小数；本位币金额选填≥0≤6 位小数；
 * - 编辑仅草稿(DRAFT)允许；若费用单已维护明细，金额必须与明细合计一致，否则后端拒绝保存。
 */
const props = defineProps<{
  modelValue: boolean
  mode: 'create' | 'edit'
  fromSource: boolean
  billId?: string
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
const isFromSourceCreate = computed(() => !isEdit.value && props.fromSource)
const title = computed(() => {
  if (isEdit.value) return '编辑费用单'
  if (props.fromSource) return '来源归集新增费用单'
  return '新增费用单'
})

interface BillFormModel {
  expenseTitle: string
  expenseType: string
  sourceDomain: string
  sourceBusinessType: string
  sourceBusinessId: string
  sourceBusinessNo: string
  sourceLineId: string
  sourceEventId: string
  expenseCategoryId: string
  expenseDate: string
  accountingDate: string
  siteId: string
  departmentId: string
  departmentName: string
  responsibleEmployeeId: string
  responsibleName: string
  supplierId: string
  supplierName: string
  invoiceNo: string
  invoiceDate: string
  invoiceType: string
  currencyCode: string
  exchangeRate: number | undefined
  netAmount: number | undefined
  taxAmount: number | undefined
  baseCurrencyCode: string
  baseNetAmount: number | undefined
  baseTaxAmount: number | undefined
  baseGrossAmount: number | undefined
  expenseDescription: string
  reason: string
}

const formRef = ref<FormInstance>()
const loading = ref(false)
const submitting = ref(false)
const record = ref<ExpenseBillVO | null>(null)
let detailSeq = 0

function blankForm(): BillFormModel {
  return {
    expenseTitle: '',
    expenseType: 'DIRECT',
    sourceDomain: '',
    sourceBusinessType: '',
    sourceBusinessId: '',
    sourceBusinessNo: '',
    sourceLineId: '',
    sourceEventId: '',
    expenseCategoryId: '',
    expenseDate: '',
    accountingDate: '',
    siteId: '',
    departmentId: '',
    departmentName: '',
    responsibleEmployeeId: '',
    responsibleName: '',
    supplierId: '',
    supplierName: '',
    invoiceNo: '',
    invoiceDate: '',
    invoiceType: '',
    currencyCode: '',
    exchangeRate: undefined,
    netAmount: 0,
    taxAmount: 0,
    baseCurrencyCode: '',
    baseNetAmount: undefined,
    baseTaxAmount: undefined,
    baseGrossAmount: undefined,
    expenseDescription: '',
    reason: ''
  }
}

const form = reactive<BillFormModel>(blankForm())

function round6(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000000) / 1000000
}

const grossAmount = computed<number>(() => round6((form.netAmount ?? 0) + (form.taxAmount ?? 0)))

function resetForm(): void {
  Object.assign(form, blankForm())
  record.value = null
}

function errorText(error: unknown, fallback: string): string {
  const normalized = normalizeError(error)
  const message = normalized.message || fallback
  return normalized.traceId === undefined ? message : `${message}（追踪号 ${normalized.traceId}）`
}

function requiredDigitsValidator(
  label: string
): (rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => void {
  return (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void): void => {
    const text = (value ?? '').trim()
    if (text === '') {
      callback(new Error(`请输入${label}`))
      return
    }
    if (!/^\d+$/.test(text)) {
      callback(new Error(`${label}必须为数字`))
      return
    }
    callback()
  }
}

function optionalDigitsValidator(
  label: string
): (rule: unknown, value: string | undefined, callback: (error?: string | Error) => void) => void {
  return (_rule: unknown, value: string | undefined, callback: (error?: string | Error) => void): void => {
    const text = (value ?? '').trim()
    if (text !== '' && !/^\d+$/.test(text)) {
      callback(new Error(`${label}必须为数字`))
      return
    }
    callback()
  }
}

function validateSourceBusinessId(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    if (props.fromSource && props.mode === 'create') {
      callback(new Error('来源归集新增必须提供来源业务ID'))
      return
    }
    callback()
    return
  }
  if (!/^\d+$/.test(text)) {
    callback(new Error('来源业务ID必须为数字'))
    return
  }
  callback()
}

function validateBillCurrency(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback(new Error('请输入币种'))
    return
  }
  if (!/^[A-Za-z]{3}$/.test(text)) {
    callback(new Error('币种必须为 3 位字母代码，如 CNY'))
    return
  }
  callback()
}

function validateBaseCurrency(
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
    callback(new Error('本位币种必须为 3 位字母代码，如 CNY'))
    return
  }
  callback()
}

const rules: FormRules = {
  expenseTitle: [
    { required: true, message: '请输入费用标题', trigger: 'blur' },
    { max: 255, message: '费用标题不能超过 255 个字符', trigger: 'blur' }
  ],
  expenseType: [{ required: true, message: '请选择费用类型', trigger: 'change' }],
  sourceDomain: [
    { required: true, message: '请输入来源域', trigger: 'blur' },
    { max: 32, message: '来源域不能超过 32 个字符', trigger: 'blur' }
  ],
  sourceBusinessType: [
    { required: true, message: '请输入来源业务类型', trigger: 'blur' },
    { max: 48, message: '来源业务类型不能超过 48 个字符', trigger: 'blur' }
  ],
  sourceBusinessId: [{ validator: validateSourceBusinessId, trigger: 'blur' }],
  sourceBusinessNo: [{ max: 64, message: '来源业务单号不能超过 64 个字符', trigger: 'blur' }],
  sourceLineId: [{ validator: optionalDigitsValidator('来源明细ID'), trigger: 'blur' }],
  sourceEventId: [{ max: 128, message: '来源事件ID不能超过 128 个字符', trigger: 'blur' }],
  expenseCategoryId: [{ validator: requiredDigitsValidator('费用分类ID'), trigger: 'blur' }],
  expenseDate: [{ required: true, message: '请选择费用日期', trigger: 'change' }],
  siteId: [{ validator: optionalDigitsValidator('站点ID'), trigger: 'blur' }],
  departmentId: [{ validator: optionalDigitsValidator('部门ID'), trigger: 'blur' }],
  departmentName: [{ max: 128, message: '部门名称不能超过 128 个字符', trigger: 'blur' }],
  responsibleEmployeeId: [{ validator: optionalDigitsValidator('责任人ID'), trigger: 'blur' }],
  responsibleName: [{ max: 128, message: '责任人名称不能超过 128 个字符', trigger: 'blur' }],
  supplierId: [{ validator: optionalDigitsValidator('供应商ID'), trigger: 'blur' }],
  supplierName: [{ max: 255, message: '供应商名称不能超过 255 个字符', trigger: 'blur' }],
  invoiceNo: [{ max: 128, message: '发票号不能超过 128 个字符', trigger: 'blur' }],
  invoiceType: [{ max: 32, message: '发票类型不能超过 32 个字符', trigger: 'blur' }],
  currencyCode: [{ validator: validateBillCurrency, trigger: 'blur' }],
  baseCurrencyCode: [{ validator: validateBaseCurrency, trigger: 'blur' }],
  expenseDescription: [{ max: 2000, message: '费用说明不能超过 2000 个字符', trigger: 'blur' }],
  reason: [{ max: 500, message: '变更原因不能超过 500 个字符', trigger: 'blur' }]
}

function toOptionalNumber(value?: string | null): number | undefined {
  if (value === null || value === undefined || value === '') return undefined
  const num = Number(value)
  return Number.isFinite(num) ? num : undefined
}

async function loadEditDetail(): Promise<void> {
  if (!props.billId) {
    throw new Error('编辑模式缺少费用单 ID')
  }
  const seq = detailSeq + 1
  detailSeq = seq
  loading.value = true
  try {
    const detail = await getExpenseBill(props.billId, props.companyId)
    if (seq !== detailSeq) return
    record.value = detail
    Object.assign(form, {
      expenseTitle: detail.expenseTitle ?? '',
      expenseType: detail.expenseType ?? 'DIRECT',
      sourceDomain: detail.sourceDomain ?? '',
      sourceBusinessType: detail.sourceBusinessType ?? '',
      sourceBusinessId: detail.sourceBusinessId ?? '',
      sourceBusinessNo: detail.sourceBusinessNo ?? '',
      sourceLineId: detail.sourceLineId ?? '',
      sourceEventId: detail.sourceEventId ?? '',
      expenseCategoryId: detail.expenseCategoryId ?? '',
      expenseDate: detail.expenseDate ?? '',
      accountingDate: detail.accountingDate ?? '',
      siteId: detail.siteId ?? '',
      departmentId: detail.departmentId ?? '',
      departmentName: detail.departmentName ?? '',
      responsibleEmployeeId: detail.responsibleEmployeeId ?? '',
      responsibleName: detail.responsibleName ?? '',
      supplierId: detail.supplierId ?? '',
      supplierName: detail.supplierName ?? '',
      invoiceNo: detail.invoiceNo ?? '',
      invoiceDate: detail.invoiceDate ?? '',
      invoiceType: detail.invoiceType ?? '',
      currencyCode: detail.currencyCode ?? '',
      exchangeRate: toOptionalNumber(detail.exchangeRate),
      netAmount: detail.netAmount === null || detail.netAmount === undefined ? 0 : Number(detail.netAmount),
      taxAmount: detail.taxAmount === null || detail.taxAmount === undefined ? 0 : Number(detail.taxAmount),
      baseCurrencyCode: detail.baseCurrencyCode ?? '',
      baseNetAmount: toOptionalNumber(detail.baseNetAmount),
      baseTaxAmount: toOptionalNumber(detail.baseTaxAmount),
      baseGrossAmount: toOptionalNumber(detail.baseGrossAmount),
      expenseDescription: detail.expenseDescription ?? '',
      reason: ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== detailSeq) return
    ElMessage.error(errorText(error, '费用单详情加载失败'))
    visible.value = false
  } finally {
    if (seq === detailSeq) loading.value = false
  }
}

watch(
  () => [props.modelValue, props.mode, props.fromSource, props.billId] as const,
  async ([isVisible, mode]: [boolean, 'create' | 'edit', boolean, string | undefined]) => {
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
    ElMessage.warning('缺少公司信息，无法保存费用单')
    return
  }
  const expenseDate = (form.expenseDate ?? '').trim()
  if (expenseDate === '') {
    ElMessage.warning('费用日期不能为空')
    return
  }
  const sourceBusinessId = form.sourceBusinessId.trim()
  if (isFromSourceCreate.value && sourceBusinessId === '') {
    ElMessage.warning('来源归集新增必须提供来源业务ID')
    return
  }
  if (form.exchangeRate !== undefined && form.exchangeRate !== null) {
    if (!Number.isFinite(form.exchangeRate) || form.exchangeRate <= 0) {
      ElMessage.warning('汇率必须大于 0')
      return
    }
  }
  const net = form.netAmount ?? 0
  const tax = form.taxAmount ?? 0
  if (!Number.isFinite(net) || net < 0 || !Number.isFinite(tax) || tax < 0) {
    ElMessage.warning('不含税金额与税额必须大于等于 0')
    return
  }
  const gross = round6(net + tax)
  if (Math.round(gross * 1000000) !== Math.round(net * 1000000) + Math.round(tax * 1000000)) {
    ElMessage.warning('含税金额必须等于不含税金额与税额之和')
    return
  }
  const baseNet = form.baseNetAmount ?? undefined
  const baseTax = form.baseTaxAmount ?? undefined
  const baseGross = form.baseGrossAmount ?? undefined
  if (
    (baseNet !== undefined && (!Number.isFinite(baseNet) || baseNet < 0)) ||
    (baseTax !== undefined && (!Number.isFinite(baseTax) || baseTax < 0)) ||
    (baseGross !== undefined && (!Number.isFinite(baseGross) || baseGross < 0))
  ) {
    ElMessage.warning('本位币金额必须大于等于 0')
    return
  }
  const payload = {
    companyId: props.companyId,
    siteId: form.siteId.trim() || null,
    expenseTitle: form.expenseTitle.trim(),
    expenseType: form.expenseType,
    sourceDomain: form.sourceDomain.trim(),
    sourceBusinessType: form.sourceBusinessType.trim(),
    sourceBusinessId: sourceBusinessId || null,
    sourceBusinessNo: form.sourceBusinessNo.trim() || null,
    sourceLineId: form.sourceLineId.trim() || null,
    sourceEventId: form.sourceEventId.trim() || null,
    expenseCategoryId: form.expenseCategoryId.trim(),
    expenseDate,
    accountingDate: (form.accountingDate ?? '').trim() || null,
    departmentId: form.departmentId.trim() || null,
    departmentName: form.departmentName.trim() || null,
    responsibleEmployeeId: form.responsibleEmployeeId.trim() || null,
    responsibleName: form.responsibleName.trim() || null,
    supplierId: form.supplierId.trim() || null,
    supplierName: form.supplierName.trim() || null,
    invoiceNo: form.invoiceNo.trim() || null,
    invoiceDate: (form.invoiceDate ?? '').trim() || null,
    invoiceType: form.invoiceType.trim() || null,
    currencyCode: form.currencyCode.trim().toUpperCase(),
    exchangeRate: form.exchangeRate ?? null,
    netAmount: net,
    taxAmount: tax,
    grossAmount: gross,
    baseCurrencyCode: form.baseCurrencyCode.trim().toUpperCase() || null,
    baseNetAmount: baseNet ?? null,
    baseTaxAmount: baseTax ?? null,
    baseGrossAmount: baseGross ?? null,
    expenseDescription: form.expenseDescription.trim() || null,
    reason: form.reason.trim() || null
  }
  submitting.value = true
  try {
    if (isEdit.value) {
      if (!props.billId) throw new Error('缺少费用单 ID')
      await updateExpenseBill(props.billId, payload)
      ElMessage.success('费用单已更新')
    } else if (isFromSourceCreate.value) {
      const newId = await createExpenseBillFromSource(payload)
      ElMessage.success(`来源归集费用单已创建（ID：${newId}），状态为草稿`)
    } else {
      const newId = await createExpenseBill(payload)
      ElMessage.success(`费用单已创建（ID：${newId}），状态为草稿`)
    }
    emit('saved')
    visible.value = false
  } catch (error) {
    ElMessage.error(errorText(error, '保存费用单失败'))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    :title="title"
    size="900px"
    append-to-body
    :close-on-click-modal="false"
  >
    <div v-loading="loading" class="bill-form">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="bill-form__alert"
        :title="
          isFromSourceCreate
            ? '来源归集新增必须提供来源业务ID；来源业务键（来源域+来源业务类型+来源业务ID+来源明细ID）与来源事件ID 不可重复登记；费用单号由系统发号（GAD-EXP），新建为草稿(DRAFT)。'
            : isEdit
              ? '仅草稿(DRAFT)费用单允许修改；若该费用单已维护明细，金额必须与明细合计一致，否则需先到「费用单明细」调整明细；来源业务键与来源事件ID不可与其他费用单重复；费用单号不可变更。'
              : '费用单号由系统发号（GAD-EXP），新建为草稿(DRAFT)；来源域/来源业务类型提交时转为大写；来源业务键（来源域+来源业务类型+来源业务ID+来源明细ID）与来源事件ID 不可重复登记；费用分类须为启用分类。'
        "
      />

      <el-form ref="formRef" :model="form" :rules="rules" label-width="125px">
        <el-divider content-position="left">基础信息</el-divider>
        <el-row :gutter="12">
          <el-col :span="24">
            <el-form-item label="费用标题" prop="expenseTitle">
              <el-input
                v-model="form.expenseTitle"
                maxlength="255"
                show-word-limit
                placeholder="必填，最多 255 字符"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="费用类型" prop="expenseType">
              <el-select v-model="form.expenseType" placeholder="请选择费用类型" style="width: 100%">
                <el-option
                  v-for="item in EXPENSE_TYPE_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="费用分类ID" prop="expenseCategoryId">
              <el-input
                v-model="form.expenseCategoryId"
                maxlength="19"
                placeholder="必填，启用分类数字ID"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="费用日期" prop="expenseDate">
              <el-date-picker
                v-model="form.expenseDate"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="请选择费用日期"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="记账日期" prop="accountingDate">
              <el-date-picker
                v-model="form.accountingDate"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="选填，记账日期"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="币种" prop="currencyCode">
              <el-input
                v-model="form.currencyCode"
                maxlength="3"
                placeholder="必填，3 位字母，如 CNY"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="汇率" prop="exchangeRate">
              <el-input-number
                v-model="form.exchangeRate"
                :min="0.0000000001"
                :precision="10"
                :controls="false"
                placeholder="选填，>0，最多 10 位小数"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item label="费用说明" prop="expenseDescription">
              <el-input
                v-model="form.expenseDescription"
                type="textarea"
                :rows="3"
                maxlength="2000"
                show-word-limit
                placeholder="选填，最多 2000 字符"
              />
            </el-form-item>
          </el-col>
        </el-row>

        <el-divider content-position="left">来源信息</el-divider>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="来源域" prop="sourceDomain">
              <el-input v-model="form.sourceDomain" maxlength="32" placeholder="必填，如 GAD" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来源业务类型" prop="sourceBusinessType">
              <el-input
                v-model="form.sourceBusinessType"
                maxlength="48"
                placeholder="必填，如 VEHICLE"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来源业务ID" prop="sourceBusinessId">
              <el-input
                v-model="form.sourceBusinessId"
                maxlength="19"
                :placeholder="isFromSourceCreate ? '来源归集新增必填，数字ID' : '选填，数字ID'"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来源业务单号" prop="sourceBusinessNo">
              <el-input v-model="form.sourceBusinessNo" maxlength="64" placeholder="选填，最多 64 字符" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来源明细ID" prop="sourceLineId">
              <el-input v-model="form.sourceLineId" maxlength="19" placeholder="选填，数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="来源事件ID" prop="sourceEventId">
              <el-input v-model="form.sourceEventId" maxlength="128" placeholder="选填，最多 128 字符" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-divider content-position="left">归属与责任人</el-divider>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="站点" prop="siteId">
              <GadRefInput v-model="form.siteId" kind="location" domain-code="OFFICE" :company-id="props.companyId" clearable placeholder="请选择站点" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="部门" prop="departmentId">
              <GadRefInput v-model="form.departmentId" kind="department" :company-id="props.companyId" clearable placeholder="请选择部门" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="部门名称" prop="departmentName">
              <el-input v-model="form.departmentName" maxlength="128" placeholder="选填，最多 128 字符" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="责任人" prop="responsibleEmployeeId">
              <GadRefInput v-model="form.responsibleEmployeeId" kind="employee" :company-id="props.companyId" clearable placeholder="请选择责任人" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="责任人名称" prop="responsibleName">
              <el-input
                v-model="form.responsibleName"
                maxlength="128"
                placeholder="选填，最多 128 字符"
              />
            </el-form-item>
          </el-col>
        </el-row>

        <el-divider content-position="left">供应商与发票</el-divider>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="供应商ID" prop="supplierId">
              <el-input v-model="form.supplierId" maxlength="19" placeholder="选填，数字ID" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="供应商名称" prop="supplierName">
              <el-input v-model="form.supplierName" maxlength="255" placeholder="选填，最多 255 字符" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="发票号" prop="invoiceNo">
              <el-input v-model="form.invoiceNo" maxlength="128" placeholder="选填，最多 128 字符" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="发票日期" prop="invoiceDate">
              <el-date-picker
                v-model="form.invoiceDate"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="选填，发票日期"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="发票类型" prop="invoiceType">
              <el-input v-model="form.invoiceType" maxlength="32" placeholder="选填，最多 32 字符" />
            </el-form-item>
          </el-col>
        </el-row>

        <el-divider content-position="left">金额信息</el-divider>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="不含税金额" prop="netAmount">
              <el-input-number
                v-model="form.netAmount"
                :min="0"
                :precision="6"
                :controls="false"
                placeholder="默认 0"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="税额" prop="taxAmount">
              <el-input-number
                v-model="form.taxAmount"
                :min="0"
                :precision="6"
                :controls="false"
                placeholder="默认 0"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="含税金额">
              <el-input-number
                :model-value="grossAmount"
                :precision="6"
                :controls="false"
                disabled
                style="width: 100%"
              />
              <p class="bill-form__hint">自动计算：不含税金额 + 税额（后端强制含税金额=不含税+税额）。</p>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="本位币种" prop="baseCurrencyCode">
              <el-input
                v-model="form.baseCurrencyCode"
                maxlength="3"
                placeholder="选填，3 位字母，如 CNY"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="本位币不含税" prop="baseNetAmount">
              <el-input-number
                v-model="form.baseNetAmount"
                :min="0"
                :precision="6"
                :controls="false"
                placeholder="选填，≥0"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="本位币税额" prop="baseTaxAmount">
              <el-input-number
                v-model="form.baseTaxAmount"
                :min="0"
                :precision="6"
                :controls="false"
                placeholder="选填，≥0"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="本位币含税" prop="baseGrossAmount">
              <el-input-number
                v-model="form.baseGrossAmount"
                :min="0"
                :precision="6"
                :controls="false"
                placeholder="选填，≥0"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
        </el-row>

        <el-divider content-position="left">其他</el-divider>
        <el-row :gutter="12">
          <el-col v-if="isEdit" :span="12">
            <el-form-item label="当前状态">
              <el-input :model-value="expenseBillStatusLabel(record?.expenseStatus)" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="24">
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
          </el-col>
        </el-row>
      </el-form>
    </div>

    <template #footer>
      <div class="bill-form__footer">
        <el-button @click="visible = false">取 消</el-button>
        <el-button type="primary" :loading="submitting" @click="submit">
          {{
            isEdit ? '保存修改' : isFromSourceCreate ? '来源归集新增' : '新增费用单'
          }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<style scoped>
.bill-form {
  padding: 0 12px;
}

.bill-form__alert {
  margin-bottom: 12px;
}

.bill-form__hint {
  margin: 4px 0 0;
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.bill-form__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
