<script setup name="GadExpenseFinanceBatch" lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'

import {
  cancelExpenseFinanceBatch,
  createExpenseFinanceBatch,
  getExpenseFinanceBatch,
  listExpenseFinanceBatches,
  markExpenseFinanceBatchResult,
  sendExpenseFinanceBatch,
  updateExpenseFinanceBatch,
  validateExpenseFinanceBatch
} from '@/api/gad/expense/finance/finance-batch'
import {
  FINANCE_BATCH_RESULT_OPTIONS,
  FINANCE_BATCH_STATUS_OPTIONS,
  financeBatchStatusLabel,
  financeBatchStatusTagType,
  isFinanceBatchCancelable,
  isFinanceBatchEditable,
  isFinanceBatchResultWritable,
  isFinanceBatchSendable,
  isFinanceBatchValidatable,
  type ExpenseFinanceBatchVO
} from '@/types/gad/expense/finance/finance-batch'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-10 财务交接批次列表与状态流转页（菜单组件 gad/expense/finance/batch/index）。
 *
 * - 批次号由系统生成；仅 CREATED 允许修改，且批次已有明细时禁止修改币种与金额合计；
 * - 金额非负、最多 6 位小数且含税金额 = 未税金额 + 税额；
 * - 覆盖动作：校验（CREATED/VALIDATING → READY）、发送/重试（READY/FAILED/PARTIAL_FAILED → SENDING）、
 *   回写结果（SENDING → SUCCESS/PARTIAL_FAILED/FAILED，FAILED/PARTIAL_FAILED 结果必须填写错误信息且外部批次ID须与已发送一致）、
 *   取消（CREATED/VALIDATING/READY → CANCELLED）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:expense:finance-batch:list',
  query: 'gad:expense:finance-batch:query',
  add: 'gad:expense:finance-batch:add',
  edit: 'gad:expense:finance-batch:edit',
  validate: 'gad:expense:finance-batch:validate',
  send: 'gad:expense:finance-batch:send',
  result: 'gad:expense:finance-batch:result',
  cancel: 'gad:expense:finance-batch:cancel'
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

const NON_NEGATIVE_DECIMAL_PATTERN = /^\d{1,14}(\.\d{1,6})?$/
const CURRENCY_PATTERN = /^[A-Za-z]{3}$/

function decimalToMicros(text: string): bigint {
  const normalized = text.trim()
  const negative = normalized.startsWith('-')
  const unsigned = negative ? normalized.slice(1) : normalized
  const [intPart = '0', fracPart = ''] = unsigned.split('.')
  const micros = BigInt(intPart === '' ? '0' : intPart) * 1000000n
    + BigInt((fracPart + '000000').slice(0, 6))
  return negative ? -micros : micros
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

function validateCurrency(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback(new Error('请输入交接币种'))
    return
  }
  if (!CURRENCY_PATTERN.test(text)) {
    callback(new Error('交接币种必须为 3 位字母代码（如 CNY）'))
    return
  }
  callback()
}

function validateNonNegativeAmount(label: string) {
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
    if (!NON_NEGATIVE_DECIMAL_PATTERN.test(text)) {
      callback(new Error(`${label}必须为非负数字，最多 14 位整数、6 位小数`))
      return
    }
    callback()
  }
}

// ---------------------------------------------------------------- 列表

const loading = ref(false)
const rows = ref<ExpenseFinanceBatchVO[]>([])
const total = ref(0)

const query = reactive({
  pageNum: 1,
  pageSize: 10,
  keyword: '',
  batchStatus: '',
  accountingPeriod: '',
  currencyCode: '',
  batchDateFrom: '',
  batchDateTo: ''
})

let listRequestSeq = 0

function resetQueryFields(): void {
  query.keyword = ''
  query.batchStatus = ''
  query.accountingPeriod = ''
  query.currencyCode = ''
  query.batchDateFrom = ''
  query.batchDateTo = ''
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
  if (query.currencyCode.trim() !== '' && !CURRENCY_PATTERN.test(query.currencyCode.trim())) {
    ElMessage.warning('交接币种必须为 3 位字母代码（如 CNY）')
    return
  }
  if (
    query.batchDateFrom !== '' &&
    query.batchDateTo !== '' &&
    query.batchDateFrom > query.batchDateTo
  ) {
    ElMessage.warning('交接日期起始不能晚于结束日期')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listExpenseFinanceBatches({
      companyId: companyKey.value,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword.trim() || undefined,
      batchStatus: query.batchStatus || undefined,
      accountingPeriod: query.accountingPeriod.trim() || undefined,
      currencyCode: query.currencyCode.trim() || undefined,
      batchDateFrom: query.batchDateFrom || undefined,
      batchDateTo: query.batchDateTo || undefined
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

// ---------------------------------------------------------------- 新建 / 编辑

interface BatchFormModel {
  batchNo: string
  batchDate: string
  accountingPeriod: string
  currencyCode: string
  totalNetAmount: string
  totalTaxAmount: string
  totalGrossAmount: string
  reason: string
}

const formVisible = ref(false)
const formMode = ref<'create' | 'edit'>('create')
const editingId = ref('')
const formRef = ref<FormInstance>()
const formLoading = ref(false)
const submitting = ref(false)
let formRequestSeq = 0

const form = reactive<BatchFormModel>({
  batchNo: '',
  batchDate: '',
  accountingPeriod: '',
  currencyCode: 'CNY',
  totalNetAmount: '0',
  totalTaxAmount: '0',
  totalGrossAmount: '0',
  reason: ''
})

const rules: FormRules = {
  batchDate: [{ required: true, message: '请选择交接日期', trigger: 'change' }],
  accountingPeriod: [{ validator: validateRequiredText('财务期间', 16), trigger: 'blur' }],
  currencyCode: [
    { required: true, message: '请输入交接币种', trigger: 'blur' },
    { validator: validateCurrency, trigger: 'blur' }
  ],
  totalNetAmount: [{ validator: validateNonNegativeAmount('未税金额'), trigger: 'blur' }],
  totalTaxAmount: [{ validator: validateNonNegativeAmount('税额'), trigger: 'blur' }],
  totalGrossAmount: [{ validator: validateNonNegativeAmount('含税金额'), trigger: 'blur' }],
  reason: [{ validator: validateOptionalText('原因', 500), trigger: 'blur' }]
}

function resetFormModel(): void {
  Object.assign(form, {
    batchNo: '',
    batchDate: '',
    accountingPeriod: '',
    currencyCode: 'CNY',
    totalNetAmount: '0',
    totalTaxAmount: '0',
    totalGrossAmount: '0',
    reason: ''
  })
}

function openCreate(): void {
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('当前用户没有新增财务交接批次权限')
    return
  }
  formMode.value = 'create'
  editingId.value = ''
  resetFormModel()
  formVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

async function loadFormDetail(id: string): Promise<void> {
  const seq = formRequestSeq + 1
  formRequestSeq = seq
  formLoading.value = true
  try {
    const detail = await getExpenseFinanceBatch(id, companyKey.value)
    if (seq !== formRequestSeq) return
    Object.assign(form, {
      batchNo: detail.batchNo ?? '',
      batchDate: detail.batchDate ?? '',
      accountingPeriod: detail.accountingPeriod ?? '',
      currencyCode: detail.currencyCode ?? '',
      totalNetAmount: detail.totalNetAmount ?? '0',
      totalTaxAmount: detail.totalTaxAmount ?? '0',
      totalGrossAmount: detail.totalGrossAmount ?? '0',
      reason: ''
    })
    await nextTick(() => formRef.value?.clearValidate())
  } catch (error) {
    if (seq !== formRequestSeq) return
    ElMessage.error(errorMessage(error))
    formVisible.value = false
  } finally {
    if (seq === formRequestSeq) formLoading.value = false
  }
}

async function openEdit(row: ExpenseFinanceBatchVO): Promise<void> {
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('当前用户没有编辑财务交接批次权限')
    return
  }
  if (!isFinanceBatchEditable(row.batchStatus)) {
    ElMessage.warning('仅已创建(CREATED)状态的交接批次允许修改')
    return
  }
  formMode.value = 'edit'
  editingId.value = row.id
  resetFormModel()
  formVisible.value = true
  await nextTick()
  formRef.value?.clearValidate()
  await loadFormDetail(row.id)
}

watch(formVisible, (isVisible: boolean) => {
  if (!isVisible) {
    formRequestSeq += 1
    formLoading.value = false
    submitting.value = false
  }
})

async function submitForm(): Promise<void> {
  if (submitting.value) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法保存财务交接批次')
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
  const netMicros = decimalToMicros(form.totalNetAmount)
  const taxMicros = decimalToMicros(form.totalTaxAmount)
  const grossMicros = decimalToMicros(form.totalGrossAmount)
  if (grossMicros !== netMicros + taxMicros) {
    ElMessage.warning('含税金额必须等于不含税金额与税额之和')
    return
  }
  submitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      batchDate: form.batchDate.slice(0, 10),
      accountingPeriod: form.accountingPeriod.trim(),
      currencyCode: form.currencyCode.trim().toUpperCase(),
      totalNetAmount: form.totalNetAmount.trim(),
      totalTaxAmount: form.totalTaxAmount.trim(),
      totalGrossAmount: form.totalGrossAmount.trim(),
      reason: form.reason.trim() || null
    }
    if (formMode.value === 'edit') {
      if (editingId.value === '') throw new Error('缺少交接批次 ID')
      await updateExpenseFinanceBatch(editingId.value, payload)
      ElMessage.success('财务交接批次已更新')
    } else {
      const id = await createExpenseFinanceBatch(payload)
      ElMessage.success(`财务交接批次已创建（ID：${id}）`)
    }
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
const detail = ref<ExpenseFinanceBatchVO | null>(null)
let detailRequestSeq = 0

async function loadDetail(): Promise<void> {
  if (detailId.value === '' || companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getExpenseFinanceBatch(detailId.value, companyKey.value)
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

async function openDetail(row: ExpenseFinanceBatchVO): Promise<void> {
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('当前用户没有查看财务交接批次详情权限')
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

function applyUpdatedBatch(updated: ExpenseFinanceBatchVO | null, rowId: string): void {
  if (updated && detailVisible.value && detail.value?.id === rowId) {
    detail.value = updated
  } else if (detailVisible.value && detail.value?.id === rowId) {
    void loadDetail()
  }
}

// ---------------------------------------------------------------- 校验 / 发送 / 取消

type BatchSimpleAction = 'validate' | 'send' | 'cancel'

const actionVisible = ref(false)
const actionType = ref<BatchSimpleAction>('validate')
const actionRow = ref<ExpenseFinanceBatchVO | null>(null)
const actionSubmitting = ref(false)
const actionForm = reactive({
  reason: ''
})

const actionTitle = computed(() => {
  if (actionType.value === 'validate') return '校验财务交接批次'
  if (actionType.value === 'send') return '发送财务交接批次'
  return '取消财务交接批次'
})

const actionButtonText = computed(() => {
  if (actionType.value === 'validate') return '执行校验'
  if (actionType.value === 'send') return '确认发送'
  return '确认取消'
})

const actionAlert = computed(() => {
  if (actionType.value === 'validate') {
    return '校验仅 CREATED/VALIDATING 状态可执行：至少需要 1 条 PENDING 明细，且明细币种、费用单含税金额、合计数与批次一致；校验通过后批次进入 READY。'
  }
  if (actionType.value === 'send') {
    return '发送仅 READY 或 FAILED/PARTIAL_FAILED（重试）状态可执行；发送后批次进入 SENDING，需等待财务结果后回写结果；重试将复用原外部批次ID。'
  }
  return '取消仅 CREATED/VALIDATING/READY 状态可执行；取消后批次状态为 CANCELLED（终态），不可恢复。'
})

function openSimpleAction(row: ExpenseFinanceBatchVO, type: BatchSimpleAction): void {
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法执行交接批次动作')
    return
  }
  if (type === 'validate') {
    if (!hasPermission(PERM.validate)) {
      ElMessage.warning('当前用户没有校验财务交接批次权限')
      return
    }
    if (!isFinanceBatchValidatable(row.batchStatus)) {
      ElMessage.warning('仅 CREATED 或 VALIDATING 状态的交接批次允许校验')
      return
    }
  } else if (type === 'send') {
    if (!hasPermission(PERM.send)) {
      ElMessage.warning('当前用户没有发送财务交接批次权限')
      return
    }
    if (!isFinanceBatchSendable(row.batchStatus)) {
      ElMessage.warning('仅 READY、FAILED 或 PARTIAL_FAILED 状态的交接批次允许发送')
      return
    }
  } else {
    if (!hasPermission(PERM.cancel)) {
      ElMessage.warning('当前用户没有取消财务交接批次权限')
      return
    }
    if (!isFinanceBatchCancelable(row.batchStatus)) {
      ElMessage.warning('仅 CREATED、VALIDATING 或 READY 状态的交接批次允许取消')
      return
    }
  }
  actionType.value = type
  actionRow.value = row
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

async function submitSimpleAction(): Promise<void> {
  if (actionSubmitting.value) return
  const row = actionRow.value
  if (!row) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法执行交接批次动作')
    return
  }
  if (actionForm.reason.trim().length > 500) {
    ElMessage.warning('原因不能超过 500 个字符')
    return
  }
  actionSubmitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      reason: actionForm.reason.trim() || null
    }
    let updated: ExpenseFinanceBatchVO
    if (actionType.value === 'validate') {
      updated = await validateExpenseFinanceBatch(row.id, payload)
      ElMessage.success(`财务交接批次校验完成，当前状态：${financeBatchStatusLabel(updated.batchStatus)}`)
    } else if (actionType.value === 'send') {
      updated = await sendExpenseFinanceBatch(row.id, payload)
      ElMessage.success(`财务交接批次已发送，当前状态：${financeBatchStatusLabel(updated.batchStatus)}`)
    } else {
      updated = await cancelExpenseFinanceBatch(row.id, payload)
      ElMessage.success(`财务交接批次已取消，当前状态：${financeBatchStatusLabel(updated.batchStatus)}`)
    }
    actionVisible.value = false
    applyUpdatedBatch(updated, row.id)
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 回写结果

type BatchResultStatus = 'SUCCESS' | 'PARTIAL_FAILED' | 'FAILED'

const resultVisible = ref(false)
const resultRow = ref<ExpenseFinanceBatchVO | null>(null)
const resultFormRef = ref<FormInstance>()
const resultSubmitting = ref(false)

const resultForm = reactive<{
  batchStatus: BatchResultStatus
  externalBatchId: string
  externalResult: string
  errorMessage: string
  completedAt: string
  reason: string
}>({
  batchStatus: 'SUCCESS',
  externalBatchId: '',
  externalResult: '',
  errorMessage: '',
  completedAt: '',
  reason: ''
})

function validateResultBatchStatus(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim().toUpperCase()
  if (!['SUCCESS', 'PARTIAL_FAILED', 'FAILED'].includes(text)) {
    callback(new Error('请选择批次结果状态'))
    return
  }
  callback()
}

function validateResultExternalBatchId(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text.length > 128) {
    callback(new Error('外部批次ID不能超过 128 个字符'))
    return
  }
  const existing = (resultRow.value?.externalBatchId ?? '').trim()
  if (existing !== '' && text !== '' && text !== existing) {
    callback(new Error('外部批次ID与已发送批次不一致，重试必须复用原外部批次ID'))
    return
  }
  callback()
}

function validateResultExternalResult(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback()
    return
  }
  if (text.length > 8000) {
    callback(new Error('财务接口返回摘要不能超过 8000 个字符'))
    return
  }
  try {
    const parsed: unknown = JSON.parse(text)
    if (parsed === null) {
      callback(new Error('财务接口返回摘要必须是合法的 JSON'))
      return
    }
  } catch {
    callback(new Error('财务接口返回摘要必须是合法的 JSON'))
    return
  }
  callback()
}

function validateResultErrorMessage(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (resultForm.batchStatus !== 'SUCCESS' && text === '') {
    callback(new Error('结果状态为部分失败或失败时必须填写错误信息'))
    return
  }
  if (text.length > 2000) {
    callback(new Error('错误信息不能超过 2000 个字符'))
    return
  }
  callback()
}

function validateResultCompletedAt(
  _rule: unknown,
  value: string | undefined,
  callback: (error?: string | Error) => void
): void {
  const text = (value ?? '').trim()
  if (text === '') {
    callback()
    return
  }
  const sentAt = (resultRow.value?.sentAt ?? '').trim()
  if (sentAt !== '') {
    const completedText = formatDateTime(text)
    const sentText = formatDateTime(sentAt)
    if (completedText !== '—' && sentText !== '—' && completedText < sentText) {
      callback(new Error('完成时间不能早于发送时间'))
      return
    }
  }
  callback()
}

const resultRules: FormRules = {
  batchStatus: [{ validator: validateResultBatchStatus, trigger: 'change' }],
  externalBatchId: [{ validator: validateResultExternalBatchId, trigger: 'blur' }],
  externalResult: [{ validator: validateResultExternalResult, trigger: 'blur' }],
  errorMessage: [{ validator: validateResultErrorMessage, trigger: 'blur' }],
  completedAt: [{ validator: validateResultCompletedAt, trigger: 'change' }],
  reason: [{ validator: validateOptionalText('原因', 500), trigger: 'blur' }]
}

watch(
  () => resultForm.batchStatus,
  () => {
    void nextTick(() => resultFormRef.value?.clearValidate(['errorMessage']))
  }
)

function openResult(row: ExpenseFinanceBatchVO): void {
  if (!hasPermission(PERM.result)) {
    ElMessage.warning('当前用户没有回写批次结果权限')
    return
  }
  if (!isFinanceBatchResultWritable(row.batchStatus)) {
    ElMessage.warning('仅发送中(SENDING)状态的交接批次允许回写结果')
    return
  }
  resultRow.value = row
  Object.assign(resultForm, {
    batchStatus: 'SUCCESS' as BatchResultStatus,
    externalBatchId: row.externalBatchId ?? '',
    externalResult: '',
    errorMessage: '',
    completedAt: '',
    reason: ''
  })
  resultVisible.value = true
  void nextTick(() => resultFormRef.value?.clearValidate())
}

function handleResultVisibleChange(value: boolean): void {
  resultVisible.value = value
  if (!value) {
    resultSubmitting.value = false
    resultRow.value = null
  }
}

async function submitResult(): Promise<void> {
  if (resultSubmitting.value) return
  const row = resultRow.value
  if (!row) return
  if (companyKey.value === '') {
    ElMessage.warning('缺少公司上下文，无法回写批次结果')
    return
  }
  const instance = resultFormRef.value
  if (instance) {
    try {
      await instance.validate()
    } catch {
      return
    }
  }
  resultSubmitting.value = true
  try {
    const updated = await markExpenseFinanceBatchResult(row.id, {
      companyId: companyKey.value,
      batchStatus: resultForm.batchStatus,
      externalBatchId: resultForm.externalBatchId.trim() || null,
      externalResult: resultForm.externalResult.trim() || null,
      errorMessage: resultForm.batchStatus === 'SUCCESS' ? null : resultForm.errorMessage.trim(),
      completedAt: (resultForm.completedAt ?? '').trim() || null,
      reason: resultForm.reason.trim() || null
    })
    ElMessage.success(`批次结果已回写，当前状态：${financeBatchStatusLabel(updated.batchStatus)}`)
    resultVisible.value = false
    applyUpdatedBatch(updated, row.id)
    void getList()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    resultSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 公司切换

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  formVisible.value = false
  detailVisible.value = false
  actionVisible.value = false
  resultVisible.value = false
  formRequestSeq += 1
  formLoading.value = false
  submitting.value = false
  detailRequestSeq += 1
  detailLoading.value = false
  detail.value = null
  detailId.value = ''
  actionSubmitting.value = false
  actionRow.value = null
  resultSubmitting.value = false
  resultRow.value = null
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
  <div class="fin-batch-page app-container">
    <el-alert
      v-if="companyKey === ''"
      type="info"
      :closable="false"
      show-icon
      class="fin-batch-page__alert"
      title="当前未解析到公司上下文：财务交接批次必须按公司隔离，请先选择公司后再查询与维护。"
    />

    <el-card shadow="never" class="fin-batch-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="80"
            placeholder="批次号/外部批次ID"
            style="width: 180px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="批次状态">
          <el-select v-model="query.batchStatus" clearable placeholder="全部" style="width: 130px">
            <el-option
              v-for="item in FINANCE_BATCH_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="财务期间">
          <el-input
            v-model="query.accountingPeriod"
            clearable
            maxlength="16"
            placeholder="如 2026-12"
            style="width: 130px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="交接币种">
          <el-input
            v-model="query.currencyCode"
            clearable
            maxlength="3"
            placeholder="CNY"
            style="width: 100px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="交接日期">
          <el-date-picker
            v-model="query.batchDateFrom"
            type="date"
            value-format="YYYY-MM-DD"
            format="YYYY-MM-DD"
            placeholder="开始日期"
            style="width: 140px"
          />
          <span class="fin-batch-page__range-sep">至</span>
          <el-date-picker
            v-model="query.batchDateTo"
            type="date"
            value-format="YYYY-MM-DD"
            format="YYYY-MM-DD"
            placeholder="结束日期"
            style="width: 140px"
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
        <div class="fin-batch-page__toolbar">
          <span class="fin-batch-page__title">财务交接批次</span>
          <div class="fin-batch-page__toolbar-actions">
            <el-button v-if="hasPermission(PERM.add)" type="primary" @click="openCreate">
              新增批次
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
        empty-text="暂无财务交接批次"
      >
        <el-table-column label="批次号" prop="batchNo" min-width="170" show-overflow-tooltip />
        <el-table-column label="批次状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="financeBatchStatusTagType(row.batchStatus)" size="small">
              {{ financeBatchStatusLabel(row.batchStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="交接日期" prop="batchDate" width="110" align="center" />
        <el-table-column label="财务期间" prop="accountingPeriod" width="100" align="center" />
        <el-table-column label="币种" prop="currencyCode" width="70" align="center" />
        <el-table-column label="单据数" width="80" align="right">
          <template #default="{ row }">
            {{ row.documentCount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="未税合计" prop="totalNetAmount" width="115" align="right" />
        <el-table-column label="税额合计" prop="totalTaxAmount" width="115" align="right" />
        <el-table-column label="含税合计" prop="totalGrossAmount" width="115" align="right" />
        <el-table-column label="外部批次ID" prop="externalBatchId" min-width="160" show-overflow-tooltip />
        <el-table-column label="发送时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.sentAt) }}
          </template>
        </el-table-column>
        <el-table-column label="完成时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.completedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="350" fixed="right">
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
              v-if="hasPermission(PERM.edit) && isFinanceBatchEditable(row.batchStatus)"
              link
              type="primary"
              size="small"
              @click="openEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="hasPermission(PERM.validate) && isFinanceBatchValidatable(row.batchStatus)"
              link
              type="success"
              size="small"
              @click="openSimpleAction(row, 'validate')"
            >
              校验
            </el-button>
            <el-button
              v-if="hasPermission(PERM.send) && isFinanceBatchSendable(row.batchStatus)"
              link
              type="success"
              size="small"
              @click="openSimpleAction(row, 'send')"
            >
              {{ (row.batchStatus ?? '').toUpperCase() === 'READY' ? '发送' : '重试发送' }}
            </el-button>
            <el-button
              v-if="hasPermission(PERM.result) && isFinanceBatchResultWritable(row.batchStatus)"
              link
              type="warning"
              size="small"
              @click="openResult(row)"
            >
              回写结果
            </el-button>
            <el-button
              v-if="hasPermission(PERM.cancel) && isFinanceBatchCancelable(row.batchStatus)"
              link
              type="danger"
              size="small"
              @click="openSimpleAction(row, 'cancel')"
            >
              取消
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="fin-batch-page__pagination">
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
      :title="formMode === 'edit' ? '编辑财务交接批次' : '新增财务交接批次'"
      size="660px"
      append-to-body
      :close-on-click-modal="false"
    >
      <div v-loading="formLoading" class="fin-batch-page__form">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="fin-batch-page__form-alert"
          title="批次号由系统生成；仅 CREATED 状态允许修改；含税金额必须等于未税金额与税额之和（非负、最多 6 位小数）；批次已有明细时不允许修改币种与金额合计，请通过交接明细维护。"
        />
        <el-form ref="formRef" :model="form" :rules="rules" label-width="120px">
          <el-form-item v-if="formMode === 'edit'" label="批次号">
            <el-input :model-value="form.batchNo || '—'" disabled />
          </el-form-item>
          <el-form-item label="交接日期" prop="batchDate">
            <el-date-picker
              v-model="form.batchDate"
              type="date"
              value-format="YYYY-MM-DD"
              format="YYYY-MM-DD"
              placeholder="请选择交接日期"
              style="width: 200px"
            />
          </el-form-item>
          <el-form-item label="财务期间" prop="accountingPeriod">
            <el-input v-model="form.accountingPeriod" maxlength="16" placeholder="必填，最多 16 字符，如 2026-12" />
          </el-form-item>
          <el-form-item label="交接币种" prop="currencyCode">
            <el-input v-model="form.currencyCode" maxlength="3" placeholder="3 位字母，如 CNY" style="width: 160px" />
          </el-form-item>
          <el-form-item label="未税金额" prop="totalNetAmount">
            <el-input v-model="form.totalNetAmount" maxlength="21" placeholder="非负，最多 6 位小数" />
          </el-form-item>
          <el-form-item label="税额" prop="totalTaxAmount">
            <el-input v-model="form.totalTaxAmount" maxlength="21" placeholder="非负，最多 6 位小数" />
          </el-form-item>
          <el-form-item label="含税金额" prop="totalGrossAmount">
            <el-input v-model="form.totalGrossAmount" maxlength="21" placeholder="必须等于未税金额与税额之和" />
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
        <div class="fin-batch-page__footer">
          <el-button @click="formVisible = false">取 消</el-button>
          <el-button type="primary" :loading="submitting" @click="submitForm">
            {{ formMode === 'edit' ? '保存修改' : '新增批次' }}
          </el-button>
        </div>
      </template>
    </el-drawer>

    <el-dialog
      :model-value="actionVisible"
      :title="actionTitle"
      width="560px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleActionVisibleChange"
    >
      <div v-if="actionRow" class="fin-batch-page__action">
        <el-descriptions :column="2" border size="small" class="fin-batch-page__action-info">
          <el-descriptions-item label="批次号">{{ actionRow.batchNo || '—' }}</el-descriptions-item>
          <el-descriptions-item label="当前状态">
            <el-tag :type="financeBatchStatusTagType(actionRow.batchStatus)" size="small">
              {{ financeBatchStatusLabel(actionRow.batchStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="财务期间">{{ actionRow.accountingPeriod || '—' }}</el-descriptions-item>
          <el-descriptions-item label="单据数">{{ actionRow.documentCount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="含税合计">
            {{ actionRow.totalGrossAmount ?? '—' }} {{ actionRow.currencyCode || '' }}
          </el-descriptions-item>
          <el-descriptions-item label="币种">{{ actionRow.currencyCode || '—' }}</el-descriptions-item>
        </el-descriptions>
        <el-alert
          :type="actionType === 'cancel' ? 'warning' : 'info'"
          :closable="false"
          show-icon
          class="fin-batch-page__action-alert"
          :title="actionAlert"
        />
        <el-form label-width="80px">
          <el-form-item label="原因">
            <el-input
              v-model="actionForm.reason"
              type="textarea"
              :rows="3"
              maxlength="500"
              show-word-limit
              placeholder="选填，留空使用系统默认原因"
            />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <div class="fin-batch-page__footer">
          <el-button @click="handleActionVisibleChange(false)">取 消</el-button>
          <el-button
            :type="actionType === 'cancel' ? 'danger' : 'primary'"
            :loading="actionSubmitting"
            @click="submitSimpleAction"
          >
            {{ actionButtonText }}
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-dialog
      :model-value="resultVisible"
      title="回写财务交接批次结果"
      width="660px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleResultVisibleChange"
    >
      <div v-if="resultRow" class="fin-batch-page__action">
        <el-descriptions :column="2" border size="small" class="fin-batch-page__action-info">
          <el-descriptions-item label="批次号">{{ resultRow.batchNo || '—' }}</el-descriptions-item>
          <el-descriptions-item label="当前状态">
            <el-tag :type="financeBatchStatusTagType(resultRow.batchStatus)" size="small">
              {{ financeBatchStatusLabel(resultRow.batchStatus) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="已分配外部批次ID">
            {{ resultRow.externalBatchId || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="发送时间">{{ formatDateTime(resultRow.sentAt) }}</el-descriptions-item>
        </el-descriptions>
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="fin-batch-page__action-alert"
          title="回写仅发送中(SENDING)状态可执行；外部批次ID已存在时重试必须复用原值；结果为部分失败或失败时必须填写错误信息；财务接口返回摘要如填写必须为合法 JSON；完成时间不能早于发送时间，留空则取当前时间。"
        />
        <el-form ref="resultFormRef" :model="resultForm" :rules="resultRules" label-width="120px">
          <el-form-item label="结果状态" prop="batchStatus">
            <el-select v-model="resultForm.batchStatus" style="width: 200px">
              <el-option
                v-for="item in FINANCE_BATCH_RESULT_OPTIONS"
                :key="item.value"
                :label="item.label"
                :value="item.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="外部批次ID" prop="externalBatchId">
            <el-input
              v-model="resultForm.externalBatchId"
              maxlength="128"
              :placeholder="
                resultRow.externalBatchId
                  ? '已发送批次须复用原外部批次ID'
                  : '选填，留空则使用系统默认外部批次ID'
              "
            />
          </el-form-item>
          <el-form-item label="财务接口返回摘要" prop="externalResult">
            <el-input
              v-model="resultForm.externalResult"
              type="textarea"
              :rows="4"
              maxlength="8000"
              show-word-limit
              placeholder="选填，必须为合法 JSON，最多 8000 字符"
            />
          </el-form-item>
          <el-form-item label="错误信息" prop="errorMessage">
            <el-input
              v-model="resultForm.errorMessage"
              type="textarea"
              :rows="3"
              maxlength="2000"
              show-word-limit
              :placeholder="
                resultForm.batchStatus === 'SUCCESS'
                  ? '成功结果无需填写错误信息'
                  : '必填，最多 2000 字符'
              "
            />
          </el-form-item>
          <el-form-item label="完成时间" prop="completedAt">
            <el-date-picker
              v-model="resultForm.completedAt"
              type="datetime"
              value-format="YYYY-MM-DD HH:mm:ss"
              format="YYYY-MM-DD HH:mm:ss"
              placeholder="选填，留空取当前时间"
              style="width: 220px"
            />
          </el-form-item>
          <el-form-item label="原因" prop="reason">
            <el-input
              v-model="resultForm.reason"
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
        <div class="fin-batch-page__footer">
          <el-button @click="handleResultVisibleChange(false)">取 消</el-button>
          <el-button type="primary" :loading="resultSubmitting" @click="submitResult">
            回写结果
          </el-button>
        </div>
      </template>
    </el-dialog>

    <el-drawer
      :model-value="detailVisible"
      title="财务交接批次详情"
      size="700px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="fin-batch-page__detail">
        <el-descriptions v-if="detail" :column="2" border>
          <el-descriptions-item label="批次ID">{{ detail.id || '—' }}</el-descriptions-item>
          <el-descriptions-item label="公司ID">{{ detail.companyId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="批次号">{{ detail.batchNo || '—' }}</el-descriptions-item>
          <el-descriptions-item label="批次状态">
            <el-tag :type="financeBatchStatusTagType(detail.batchStatus)" size="small">
              {{ financeBatchStatusLabel(detail.batchStatus) }}
            </el-tag>
            （{{ detail.batchStatus || '—' }}）
          </el-descriptions-item>
          <el-descriptions-item label="交接日期">{{ detail.batchDate || '—' }}</el-descriptions-item>
          <el-descriptions-item label="财务期间">{{ detail.accountingPeriod || '—' }}</el-descriptions-item>
          <el-descriptions-item label="币种">{{ detail.currencyCode || '—' }}</el-descriptions-item>
          <el-descriptions-item label="单据数">{{ detail.documentCount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="未税合计">{{ detail.totalNetAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="税额合计">{{ detail.totalTaxAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="含税合计">{{ detail.totalGrossAmount ?? '—' }}</el-descriptions-item>
          <el-descriptions-item label="外部批次ID">{{ detail.externalBatchId || '—' }}</el-descriptions-item>
          <el-descriptions-item label="发送时间">{{ formatDateTime(detail.sentAt) }}</el-descriptions-item>
          <el-descriptions-item label="完成时间">{{ formatDateTime(detail.completedAt) }}</el-descriptions-item>
          <el-descriptions-item label="创建人">{{ detail.createdBy || '—' }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ formatDateTime(detail.createdAt) }}</el-descriptions-item>
          <el-descriptions-item label="更新时间">{{ formatDateTime(detail.updatedAt) }}</el-descriptions-item>
          <el-descriptions-item label="错误信息" :span="2">
            <div class="fin-batch-page__pre">{{ detail.errorMessage || '—' }}</div>
          </el-descriptions-item>
          <el-descriptions-item label="财务接口返回摘要" :span="2">
            <div class="fin-batch-page__pre">{{ detail.externalResult || '—' }}</div>
          </el-descriptions-item>
        </el-descriptions>
        <el-empty v-else-if="!detailLoading" description="暂无详情数据" />
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.fin-batch-page__alert {
  margin-bottom: 12px;
}

.fin-batch-page__filter {
  margin-bottom: 12px;
}

.fin-batch-page__filter :deep(.el-form-item) {
  margin-bottom: 0;
}

.fin-batch-page__range-sep {
  margin: 0 6px;
  color: #909399;
}

.fin-batch-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.fin-batch-page__title {
  font-size: 15px;
  font-weight: 600;
}

.fin-batch-page__toolbar-actions {
  display: flex;
  gap: 8px;
}

.fin-batch-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.fin-batch-page__form {
  padding: 0 12px;
}

.fin-batch-page__form-alert {
  margin-bottom: 12px;
}

.fin-batch-page__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.fin-batch-page__action-info {
  margin-bottom: 12px;
}

.fin-batch-page__action-alert {
  margin-bottom: 12px;
}

.fin-batch-page__detail {
  padding: 0 12px;
}

.fin-batch-page__pre {
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
