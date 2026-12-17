<script setup name="GadExpenseReconciliation" lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  closeExpenseReconciliation,
  confirmExpenseReconciliation,
  createExpenseReconciliation,
  getExpenseReconciliation,
  listExpenseReconciliations
} from '@/api/gad/expense/finance/reconciliation'
import {
  RECONCILIATION_RESULT_OPTIONS,
  RECONCILIATION_STATUS_OPTIONS,
  RECONCILIATION_TYPE_OPTIONS,
  isReconciliationClosable,
  isReconciliationConfirmable,
  reconciliationResultLabel,
  reconciliationResultTagType,
  reconciliationStatusLabel,
  reconciliationStatusTagType,
  reconciliationTypeLabel,
  type ExpenseReconciliationVO,
  type ReconciliationResult,
  type ReconciliationType
} from '@/types/gad/expense/finance/reconciliation'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-10 财务对账记录列表与确认/关闭页（菜单组件 gad/expense/finance/reconciliation/index）。
 *
 * - 对账编号由系统生成；BATCH 必填交接批次ID，PERIOD 必填财务期间，EXPENSE 可选批次与期间；
 * - 内外部金额允许带符号且最多 6 位小数，差异金额 = 内部金额 - 财务系统金额 由服务端计算；
 * - MATCHED 要求差异为 0、DIFFERENT 要求差异非 0；非 MATCHED 必须填写差异原因；
 * - 状态机 OPEN → CONFIRMED/CLOSED，CONFIRMED → CLOSED（CLOSED 终态）；关闭时必须存在差异原因。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:expense:reconciliation:list',
  query: 'gad:expense:reconciliation:query',
  add: 'gad:expense:reconciliation:add',
  confirm: 'gad:expense:reconciliation:confirm',
  close: 'gad:expense:reconciliation:close'
} as const

function hasPermission(code: string): boolean {
  return checkPermi([code])
}

function errorMessage(error: unknown): string {
  const normalized = normalizeError(error)
  return normalized.traceId === undefined
    ? normalized.message
    : `${normalized.message}（追踪号 ${normalized.traceId}）`
}

const SIGNED_DECIMAL_PATTERN = /^-?\d{1,14}(\.\d{1,6})?$/
const CURRENCY_PATTERN = /^[A-Za-z]{3}$/
const ID_PATTERN = /^[1-9]\d*$/

function decimalToMicros(text: string): bigint {
  const normalized = text.trim()
  const negative = normalized.startsWith('-')
  const unsigned = negative ? normalized.slice(1) : normalized
  const [intPart = '0', fracPart = ''] = unsigned.split('.')
  const micros = BigInt(intPart === '' ? '0' : intPart) * 1000000n
    + BigInt((fracPart + '000000').slice(0, 6))
  return negative ? -micros : micros
}

function formatMicros(value: bigint): string {
  const negative = value < 0n
  const abs = negative ? -value : value
  const intPart = abs / 1000000n
  const fracPart = (abs % 1000000n).toString().padStart(6, '0').replace(/0+$/, '')
  const text = fracPart === '' ? intPart.toString() : `${intPart.toString()}.${fracPart}`
  return negative && abs !== 0n ? `-${text}` : text
}

function validateRequiredText(label: string, maxLength: number) {
  return (
    _rule: unknown,
    value: string | undefined,
    callback: (error?: string | Error) => void
  ): void => {
    const text = (value ?? '').trim()
    if (text === '') {
      callback(new Error(`请输入${label}`))
      return
    }
    if (text.length > maxLength) {
      callback(new Error(`${label}不能超过 ${maxLength} 个字符`))
      return
    }
    callback()
  }
}

function validateOptionalText(label: string, maxLength: number) {
  return (
    _rule: unknown,
    value: string | undefined,
    callback: (error?: string | Error) => void
  ): void => {
    const text = (value ?? '').trim()
    if (text.length > maxLength) {
      callback(new Error(`${label}不能超过 ${maxLength} 个字符`))
      return
    }
    callback()
  }
}

function validateOptionalIdField(label: string) {
  return (
    _rule: unknown,
    value: string | undefined,
    callback: (error?: string | Error) => void
  ): void => {
    const text = (value ?? '').trim()
    if (text !== '' && !ID_PATTERN.test(text)) {
      callback(new Error(`${label}必须为正整数`))
      return
    }
    callback()
  }
}

function validateSignedAmount(label: string) {
  return (
    _rule: unknown,
    value: string | undefined,
    callback: (error?: string | Error) => void
  ): void => {
    const text = (value ?? '').trim()
    if (text === '') {
      callback(new Error(`请输入${label}`))
      return
    }
    if (!SIGNED_DECIMAL_PATTERN.test(text)) {
      callback(new Error(`${label}必须为数字（可带负号），最多 14 位整数、6 位小数`))
      return
    }
    callback()
  }
}

function validateCurrency(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback(new Error('请输入币种'))
    return
  }
  if (!CURRENCY_PATTERN.test(text)) {
    callback(new Error('币种必须为 3 位字母代码（如 CNY）'))
    return
  }
  callback()
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ExpenseReconciliationVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  reconciliationType: '',
  reconciliationResult: '',
  reconciliationStatus: '',
  batchId: '',
  accountingPeriod: '',
  currencyCode: ''
})

let listRequestSeq = 0

function resetQueryFields(): void {
  query.keyword = ''
  query.reconciliationType = ''
  query.reconciliationResult = ''
  query.reconciliationStatus = ''
  query.batchId = ''
  query.accountingPeriod = ''
  query.currencyCode = ''
}

async function getList(): Promise<void> {
  if (companyKey.value === '') {
    rows.value = []
    total.value = 0
    return
  }
  if (!hasPermission(PERM.list)) {
    rows.value = []
    total.value = 0
    return
  }
  const batchId = query.batchId.trim()
  if (batchId !== '' && !ID_PATTERN.test(batchId)) {
    ElMessage.warning('交接批次ID必须为正整数')
    return
  }
  if (query.currencyCode.trim() !== '' && !CURRENCY_PATTERN.test(query.currencyCode.trim())) {
    ElMessage.warning('币种必须为 3 位字母代码（如 CNY）')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listExpenseReconciliations({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword.trim() || undefined,
      reconciliationType: query.reconciliationType || undefined,
      reconciliationResult: query.reconciliationResult || undefined,
      reconciliationStatus: query.reconciliationStatus || undefined,
      batchId: batchId || undefined,
      accountingPeriod: query.accountingPeriod.trim() || undefined,
      currencyCode: query.currencyCode.trim() || undefined
    })
    if (seq !== listRequestSeq) return
    rows.value = result.rows
    total.value = result.total
  } catch (error) {
    if (seq !== listRequestSeq) return
    rows.value = []
    total.value = 0
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === listRequestSeq) loading.value = false
  }
}

function handleQuery(): void {
  query.pageNum = 1
  void getList()
}

function resetQuery(): void {
  resetQueryFields()
  query.pageNum = 1
  void getList()
}

function handlePageChange(page: number): void {
  query.pageNum = page
  void getList()
}

function handleSizeChange(size: number): void {
  query.pageSize = size
  query.pageNum = 1
  void getList()
}

// ---------------------------------------------------------------- 新增对账记录

interface ReconciliationFormModel {
  reconciliationType: string
  batchId: string
  accountingPeriod: string
  internalAmount: string
  externalAmount: string
  currencyCode: string
  reconciliationResult: string
  differenceReason: string
  reason: string
}

const formVisible = ref(false)
const formRef = ref<FormInstance>()
const submitting = ref(false)

const form = reactive<ReconciliationFormModel>({
  reconciliationType: 'EXPENSE',
  batchId: '',
  accountingPeriod: '',
  internalAmount: '',
  externalAmount: '',
  currencyCode: 'CNY',
  reconciliationResult: '',
  differenceReason: '',
  reason: ''
})

const formDifference = computed<string>(() => {
  const internal = form.internalAmount.trim()
  const external = form.externalAmount.trim()
  if (!SIGNED_DECIMAL_PATTERN.test(internal) || !SIGNED_DECIMAL_PATTERN.test(external)) {
    return '—'
  }
  return formatMicros(decimalToMicros(internal) - decimalToMicros(external))
})

function validateBatchId(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (form.reconciliationType === 'BATCH' && text === '') {
    callback(new Error('按交接批次对账必须填写交接批次ID'))
    return
  }
  if (text !== '' && !ID_PATTERN.test(text)) {
    callback(new Error('交接批次ID必须为正整数'))
    return
  }
  callback()
}

function validateAccountingPeriod(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (form.reconciliationType === 'PERIOD' && text === '') {
    callback(new Error('按财务期间对账必须填写财务期间'))
    return
  }
  if (text.length > 16) {
    callback(new Error('财务期间不能超过 16 个字符'))
    return
  }
  callback()
}

function validateDifferenceReason(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  const result = form.reconciliationResult.trim().toUpperCase()
  if (result !== '' && result !== 'MATCHED' && text === '') {
    callback(new Error('非 MATCHED 对账记录必须填写差异原因'))
    return
  }
  if (text.length > 2000) {
    callback(new Error('差异原因不能超过 2000 个字符'))
    return
  }
  callback()
}

const rules: FormRules = {
  reconciliationType: [{ required: true, message: '请选择对账类型', trigger: 'change' }],
  batchId: [{ validator: validateBatchId, trigger: 'blur' }],
  accountingPeriod: [{ validator: validateAccountingPeriod, trigger: 'blur' }],
  internalAmount: [{ validator: validateSignedAmount('GAD金额'), trigger: 'blur' }],
  externalAmount: [{ validator: validateSignedAmount('财务系统金额'), trigger: 'blur' }],
  currencyCode: [
    { required: true, message: '请输入币种', trigger: 'blur' },
    { validator: validateCurrency, trigger: 'blur' }
  ],
  reconciliationResult: [{ required: true, message: '请选择对账结果', trigger: 'change' }],
  differenceReason: [{ validator: validateDifferenceReason, trigger: 'blur' }],
  reason: [{ validator: validateOptionalText('原因', 500), trigger: 'blur' }]
}

function resetFormModel(): void {
  Object.assign(form, {
    reconciliationType: 'EXPENSE',
    batchId: '',
    accountingPeriod: '',
    internalAmount: '',
    externalAmount: '',
    currencyCode: 'CNY',
    reconciliationResult: '',
    differenceReason: '',
    reason: ''
  })
}

watch(
  () => form.reconciliationType,
  () => {
    void nextTick(() => formRef.value?.clearValidate(['batchId', 'accountingPeriod']))
  }
)

watch(
  () => form.reconciliationResult,
  () => {
    void nextTick(() => formRef.value?.clearValidate(['differenceReason']))
  }
)

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增财务对账记录权限')
    return
  }
  resetFormModel()
  formVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

watch(formVisible, (value: boolean) => {
  if (!value) {
    submitting.value = false
  }
})

async function submitForm(): Promise<void> {
  if (submitting.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法新增财务对账记录')
    return
  }
  const instance = formRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  const result = form.reconciliationResult.trim().toUpperCase() as ReconciliationResult
  const diffMicros = decimalToMicros(form.internalAmount) - decimalToMicros(form.externalAmount)
  if (result === 'MATCHED' && diffMicros !== 0n) {
    ElMessage.warning('对账结果为 MATCHED 时差异金额必须为 0')
    return
  }
  if (result === 'DIFFERENT' && diffMicros === 0n) {
    ElMessage.warning('对账结果为 DIFFERENT 时差异金额不能为 0')
    return
  }
  const differenceReason = form.differenceReason.trim()
  if (result !== 'MATCHED' && differenceReason === '') {
    ElMessage.warning('非 MATCHED 对账记录必须填写差异原因')
    return
  }
  submitting.value = true
  try {
    const id = await createExpenseReconciliation({
      companyId: companyKey.value,
      reconciliationType: form.reconciliationType.trim().toUpperCase() as ReconciliationType,
      batchId: form.batchId.trim() || null,
      accountingPeriod: form.accountingPeriod.trim() || null,
      internalAmount: form.internalAmount.trim(),
      externalAmount: form.externalAmount.trim(),
      currencyCode: form.currencyCode.trim().toUpperCase(),
      reconciliationResult: result,
      differenceReason: differenceReason || null,
      reason: form.reason.trim() || null
    })
    ElMessage.success(`财务对账记录已创建（ID：${id}）`)
    formVisible.value = false
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    submitting.value = false
  }
}

// ---------------------------------------------------------------- 详情

const detailVisible = ref(false)
const detailLoading = ref(false)
const detailId = ref('')
const detail = ref<ExpenseReconciliationVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getExpenseReconciliation(detailId.value, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
    detailVisible.value = false
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

async function openDetail(row: ExpenseReconciliationVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看财务对账记录详情权限')
    return
  }
  detailId.value = row.id
  detail.value = null
  detailVisible.value = true
  await loadDetail()
}

function handleDetailVisibleChange(value: boolean): void {
  detailVisible.value = value
  if (!value) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
    detailId.value = ''
  }
}

// ---------------------------------------------------------------- 确认 / 关闭

type ReconciliationActionType = 'confirm' | 'close'

const actionVisible = ref(false)
const actionType = ref<ReconciliationActionType>('confirm')
const actionRow = ref<ExpenseReconciliationVO | null>(null)
const actionSubmitting = ref(false)
const actionForm = reactive({
  differenceReason: '',
  reason: ''
})

const actionTitle = computed(() =>
  actionType.value === 'confirm' ? '确认财务对账记录' : '关闭财务对账记录'
)

const actionButtonText = computed(() =>
  actionType.value === 'confirm' ? '确认对账' : '确认关闭'
)

const actionAlert = computed(() =>
  actionType.value === 'confirm'
    ? '仅待处理(OPEN)状态允许确认；确认后状态为 CONFIRMED，并记录处理人与处理时间。非 MATCHED 对账记录必须存在差异原因（留空保持原差异原因，可在此补录）。'
    : '仅待处理(OPEN)或已确认(CONFIRMED)状态允许关闭；关闭后状态为 CLOSED（终态），并记录处理人与处理时间。关闭时原记录差异原因为空则必须在此补录（差异原因留空保持原值）。'
)

function openConfirm(row: ExpenseReconciliationVO): void {
  if (!hasPermission(PERM.confirm)) {
    ElMessage.warning('当前用户没有确认财务对账记录权限')
    return
  }
  if (!isReconciliationConfirmable(row.reconciliationStatus)) {
    ElMessage.warning('仅待处理(OPEN)状态的对账记录允许确认')
    return
  }
  actionType.value = 'confirm'
  actionRow.value = row
  actionForm.differenceReason = row.differenceReason ?? ''
  actionForm.reason = ''
  actionVisible.value = true
}

function openClose(row: ExpenseReconciliationVO): void {
  if (!hasPermission(PERM.close)) {
    ElMessage.warning('当前用户没有关闭财务对账记录权限')
    return
  }
  if (!isReconciliationClosable(row.reconciliationStatus)) {
    ElMessage.warning('已关闭(CLOSED)状态的对账记录不可再次关闭')
    return
  }
  actionType.value = 'close'
  actionRow.value = row
  actionForm.differenceReason = row.differenceReason ?? ''
  actionForm.reason = ''
  actionVisible.value = true
}

function handleActionVisibleChange(value: boolean): void {
  actionVisible.value = value
  if (!value) {
    actionSubmitting.value = false
    actionRow.value = null
  }
}

async function submitAction(): Promise<void> {
  if (actionSubmitting.value) return
  const row = actionRow.value
  if (!row) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法执行对账记录动作')
    return
  }
  const differenceReason = actionForm.differenceReason.trim()
  const reason = actionForm.reason.trim()
  if (differenceReason.length > 2000) {
    ElMessage.warning('差异原因不能超过 2000 个字符')
    return
  }
  if (reason.length > 500) {
    ElMessage.warning('原因不能超过 500 个字符')
    return
  }
  const existingReason = (row.differenceReason ?? '').trim()
  const finalReason = differenceReason !== '' ? differenceReason : existingReason
  const result = (row.reconciliationResult ?? '').trim().toUpperCase()
  if (actionType.value === 'confirm') {
    if (result !== 'MATCHED' && finalReason === '') {
      ElMessage.warning('非 MATCHED 对账记录必须填写差异原因')
      return
    }
  } else if (finalReason === '') {
    ElMessage.warning('关闭对账记录必须填写差异原因')
    return
  }
  actionSubmitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      differenceReason: differenceReason || null,
      reason: reason || null
    }
    const updated = actionType.value === 'confirm'
      ? await confirmExpenseReconciliation(row.id, payload)
      : await closeExpenseReconciliation(row.id, payload)
    ElMessage.success(
      actionType.value === 'confirm'
        ? `对账记录已确认，当前状态：${reconciliationStatusLabel(updated.reconciliationStatus)}`
        : `对账记录已关闭，当前状态：${reconciliationStatusLabel(updated.reconciliationStatus)}`
    )
    actionVisible.value = false
    if (detailVisible.value && detail.value?.id === row.id) {
      detail.value = updated
    }
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  detailVisible.value = false
  actionVisible.value = false
  submitting.value = false
  actionSubmitting.value = false
  actionRow.value = null
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  detailId.value = ''
  listRequestSeq += 1
  loading.value = false
  rows.value = []
  total.value = 0
  resetQueryFields()
  query.pageNum = 1
  if (value !== '') {
    void getList()
  }
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="recon-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="recon-page__alert"
      title="当前未解析到公司上下文：财务对账记录必须按公司隔离，请先选择公司后再查询与维护。"
    />

    <el-card shadow="never" class="recon-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="80"
            placeholder="对账编号/差异原因"
            style="width: 180px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="对账类型">
          <el-select v-model="query.reconciliationType" clearable placeholder="全部" style="width: 125px">
            <el-option
              v-for="item in RECONCILIATION_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="对账结果">
          <el-select v-model="query.reconciliationResult" clearable placeholder="全部" style="width: 105px">
            <el-option
              v-for="item in RECONCILIATION_RESULT_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="对账状态">
          <el-select v-model="query.reconciliationStatus" clearable placeholder="全部" style="width: 110px">
            <el-option
              v-for="item in RECONCILIATION_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="交接批次ID">
          <el-input
            v-model="query.batchId"
            clearable
            maxlength="19"
            placeholder="数字ID"
            style="width: 130px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="财务期间">
          <el-input
            v-model="query.accountingPeriod"
            clearable
            maxlength="16"
            placeholder="如 2026-12"
            style="width: 120px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="币种">
          <el-input
            v-model="query.currencyCode"
            clearable
            maxlength="3"
            placeholder="CNY"
            style="width: 90px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" @click="handleQuery">查询</el-button>
          <el-button @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <template #header>
        <div class="recon-page__toolbar">
          <span class="recon-page__title">财务对账记录</span>
          <div class="recon-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增对账记录
            </el-button>
          </div>
        </div>
      </template>

      <el-table
        v-loading="loading"
        :data="rows"
        border
        stripe
        row-key="id"
        empty-text="暂无财务对账记录"
      >
        <el-table-column label="对账编号" prop="reconciliationNo" min-width="160" show-overflow-tooltip />
        <el-table-column label="对账类型" width="110" align="center">
          <template #default="{ row }">
            {{ reconciliationTypeLabel(row.reconciliationType) }}
          </template>
        </el-table-column>
        <el-table-column label="对账结果" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="reconciliationResultTagType(row.reconciliationResult)" size="small">
              {{ reconciliationResultLabel(row.reconciliationResult) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="对账状态" width="90" align="center">
          <template #default="{ row }">
            <el-tag :type="reconciliationStatusTagType(row.reconciliationStatus)" size="small">
              {{ reconciliationStatusLabel(row.reconciliationStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="GAD金额" prop="internalAmount" width="115" align="right" />
        <el-table-column label="财务系统金额" prop="externalAmount" width="115" align="right" />
        <el-table-column label="差异金额" prop="differenceAmount" width="110" align="right" />
        <el-table-column label="币种" prop="currencyCode" width="70" align="center" />
        <el-table-column label="交接批次ID" prop="batchId" width="130" show-overflow-tooltip />
        <el-table-column label="财务期间" prop="accountingPeriod" width="100" align="center" />
        <el-table-column label="差异原因" prop="differenceReason" min-width="170" show-overflow-tooltip />
        <el-table-column label="处理人" prop="handledBy" width="110" show-overflow-tooltip />
        <el-table-column label="处理时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.handledAt) }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="hasPermission(PERM.query)"
              link
              type="primary"
              size="small"
              @click="openDetail(row)"
            >
              查看
            </el-button>
            <el-button
              v-if="hasPermission(PERM.confirm) && isReconciliationConfirmable(row.reconciliationStatus)"
              link
              type="success"
              size="small"
              @click="openConfirm(row)"
            >
              确认
            </el-button>
            <el-button
              v-if="hasPermission(PERM.close) && isReconciliationClosable(row.reconciliationStatus)"
              link
              type="warning"
              size="small"
              @click="openClose(row)"
            >
              关闭
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="recon-page__pagination">
        <el-pagination
          :current-page="query.pageNum"
          :page-size="query.pageSize"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </el-card>

    <el-drawer
      v-model="formVisible"
      title="新增财务对账记录"
      size="680px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div class="recon-page__form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="recon-page__form-alert"
          title="对账编号与差异金额由系统生成/计算（差异 = GAD金额 - 财务系统金额）；BATCH 必填交接批次ID且币种须与批次一致，PERIOD 必填财务期间；MATCHED 要求差异为 0，DIFFERENT 要求差异非 0，非 MATCHED 必须填写差异原因。"
        />
        <el-form ref="formRef" :model="form" :rules="rules" label-width="140px">
          <el-form-item label="对账类型" prop="reconciliationType">
            <el-select v-model="form.reconciliationType" placeholder="请选择对账类型" style="width: 220px">
              <el-option
                v-for="item in RECONCILIATION_TYPE_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="交接批次ID" prop="batchId">
            <el-input
              v-model="form.batchId"
              maxlength="19"
              :placeholder="
                form.reconciliationType === 'BATCH'
                  ? '必填，数字ID（币种须与批次一致）'
                  : '选填，数字ID'
              "
            />
          </el-form-item>
          <el-form-item label="财务期间" prop="accountingPeriod">
            <el-input
              v-model="form.accountingPeriod"
              maxlength="16"
              :placeholder="
                form.reconciliationType === 'PERIOD' ? '必填，最多 16 字符，如 2026-12' : '选填，最多 16 字符'
              "
            />
          </el-form-item>
          <el-form-item label="GAD金额" prop="internalAmount">
            <el-input v-model="form.internalAmount" maxlength="22" placeholder="可带负号，最多 6 位小数" />
          </el-form-item>
          <el-form-item label="财务系统金额" prop="externalAmount">
            <el-input v-model="form.externalAmount" maxlength="22" placeholder="可带负号，最多 6 位小数" />
          </el-form-item>
          <el-form-item label="差异金额（预览）">
            <el-input :model-value="formDifference" disabled style="width: 200px" />
          </el-form-item>
          <el-form-item label="币种" prop="currencyCode">
            <el-input v-model="form.currencyCode" maxlength="3" placeholder="3 位字母，如 CNY" style="width: 160px" />
          </el-form-item>
          <el-form-item label="对账结果" prop="reconciliationResult">
            <el-select v-model="form.reconciliationResult" placeholder="请选择对账结果" style="width: 220px">
              <el-option
                v-for="item in RECONCILIATION_RESULT_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="差异原因" prop="differenceReason">
            <el-input
              v-model="form.differenceReason"
              type="textarea"
              :rows="3"
              maxlength="2000"
              show-word-limit
              :placeholder="
                form.reconciliationResult === 'MATCHED'
                  ? '选填，最多 2000 字符'
                  : '必填（非 MATCHED 必须填写差异原因），最多 2000 字符'
              "
            />
          </el-form-item>
          <el-form-item label="原因" prop="reason">
            <el-input
              v-model="form.reason"
              type="textarea"
              :rows="2"
              maxlength="500"
              show-word-limit
              placeholder="选填，操作原因说明"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="recon-page__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="submitting" @click="submitForm">新增对账记录</el-button>
        </div>
      </template>
    </el-drawer>

    <el-dialog
      :model-value="actionVisible"
      :title="actionTitle"
      width="580px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleActionVisibleChange"
    >
      <div v-if="actionRow" class="recon-page__action">
        <el-descriptions :column="2" border size="small" class="recon-page__action-info">
          <el-descriptions-item label="对账编号">
            {{ actionRow.reconciliationNo || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="对账状态">
            <el-tag :type="reconciliationStatusTagType(actionRow.reconciliationStatus)" size="small">
              {{ reconciliationStatusLabel(actionRow.reconciliationStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="对账结果">
            <el-tag :type="reconciliationResultTagType(actionRow.reconciliationResult)" size="small">
              {{ reconciliationResultLabel(actionRow.reconciliationResult) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="差异金额">
            {{ actionRow.differenceAmount ?? '—' }} {{ actionRow.currencyCode || '' }}
          </el-descriptions-item>
          <el-descriptions-item label="原差异原因" :span="2">
            {{ actionRow.differenceReason || '—' }}
          </el-descriptions-item>
        </el-descriptions>
        <el-alert
          :type="actionType === 'close' ? 'warning' : 'info'"
          :closable="false"
          show-icon
          class="recon-page__action-alert"
          :title="actionAlert"
        />
        <el-form label-width="100px">
          <el-form-item label="差异原因">
            <el-input
              v-model="actionForm.differenceReason"
              type="textarea"
              :rows="3"
              maxlength="2000"
              show-word-limit
              placeholder="留空保持原差异原因；原记录无差异原因时必须填写"
            />
          </el-form-item>
          <el-form-item label="原因">
            <el-input
              v-model="actionForm.reason"
              type="textarea"
              :rows="2"
              maxlength="500"
              show-word-limit
              placeholder="选填，留空使用系统默认原因"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="recon-page__footer">
          <el-button @click="handleActionVisibleChange(false)">取 消</el-button>
          <el-button
            :type="actionType === 'close' ? 'warning' : 'primary'"
            :loading="actionSubmitting"
            @click="submitAction"
          >
            {{ actionButtonText }}
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="财务对账记录详情"
      size="680px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="recon-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="对账记录ID">{{ detail.id || '—' }}</el-descriptions-item>
          <el-descriptions-item label="公司ID">{{ detail.companyId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="对账编号">{{ detail.reconciliationNo || '—' }}</el-descriptions-item>
          <el-descriptions-item label="对账类型">
            {{ reconciliationTypeLabel(detail.reconciliationType) }}（{{ detail.reconciliationType || '—' }}）
          </el-descriptions-item>
          <el-descriptions-item label="对账结果">
            <el-tag :type="reconciliationResultTagType(detail.reconciliationResult)" size="small">
              {{ reconciliationResultLabel(detail.reconciliationResult) }}
            </el-tag>
            （{{ detail.reconciliationResult || '—' }}）
          </el-descriptions-item>
          <el-descriptions-item label="对账状态">
            <el-tag :type="reconciliationStatusTagType(detail.reconciliationStatus)" size="small">
              {{ reconciliationStatusLabel(detail.reconciliationStatus) }}
            </el-tag>
            （{{ detail.reconciliationStatus || '—' }}）
          </el-descriptions-item>
          <el-descriptions-item label="交接批次ID">{{ detail.batchId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="财务期间">{{ detail.accountingPeriod || '—' }}</el-descriptions-item>
          <el-descriptions-item label="GAD金额">{{ detail.internalAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="财务系统金额">{{ detail.externalAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="差异金额">{{ detail.differenceAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="币种">{{ detail.currencyCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="处理人">{{ detail.handledBy || '—' }}</el-descriptions-item>
          <el-descriptions-item label="处理时间">{{ formatDateTime(detail.handledAt) }}</el-descriptions-item>
          <el-descriptions-item label="创建时间" :span="2">
            {{ formatDateTime(detail.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="差异原因" :span="2">
            <div class="recon-page__pre">{{ detail.differenceReason || '—' }}</div>
          </el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!detailLoading" description="暂无详情数据" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.recon-page__alert {
  margin-bottom: 12px;
}

.recon-page__filter {
  margin-bottom: 12px;
}

.recon-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.recon-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.recon-page__title {
  font-size: 15px;
  font-weight: 600;
}

.recon-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.recon-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.recon-page__form {
  padding: 0 12px;
}

.recon-page__form-alert {
  margin-bottom: 12px;
}

.recon-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.recon-page__action-info {
  margin-bottom: 12px;
}

.recon-page__action-alert {
  margin-bottom: 12px;
}

.recon-page__detail {
  padding: 0 12px;
}

.recon-page__pre {
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
