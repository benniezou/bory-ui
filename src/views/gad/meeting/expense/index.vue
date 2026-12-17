<script setup name="GadMeetingExpense" lang="ts">
import GadRefLabel from '@/components/gad/common/GadRefLabel.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormItemRule, type FormRules } from 'element-plus'

import {
  cancelMeetingExpense,
  confirmMeetingExpense,
  createMeetingExpense,
  getMeetingExpense,
  listMeetingExpenses,
  rejectMeetingExpense,
  replaceMeetingExpenseLines,
  submitMeetingExpense,
  updateMeetingExpense
} from '@/api/gad/meeting/expense'
import {
  EXPENSE_CURRENCY_MAX_LEN,
  EXPENSE_DESCRIPTION_MAX_LEN,
  EXPENSE_LINE_DESCRIPTION_MAX_LEN,
  EXPENSE_LINE_ITEM_MAX_LEN,
  EXPENSE_REASON_MAX_LEN,
  EXPENSE_REMARK_MAX_LEN,
  EXPENSE_UNIT_CODE_MAX_LEN,
  MEETING_EXPENSE_COLLECT_STATUS_OPTIONS,
  MEETING_EXPENSE_STATUS_OPTIONS,
  MEETING_EXPENSE_TYPE_OPTIONS,
  canCancelExpense,
  canConfirmExpense,
  canRejectExpense,
  canSubmitExpense,
  expenseCollectStatusLabel,
  expenseCollectStatusTagType,
  expenseRegistrationStatusLabel,
  expenseRegistrationStatusTagType,
  expenseTypeLabel,
  isExpenseCollectLocked,
  isExpenseEditable,
  type MeetingExpenseLinePayload,
  type MeetingExpenseLineVO,
  type MeetingExpenseVO
} from '@/types/gad/meeting/expense'
import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { formatDateTime } from '@/utils/gad/common/display'
import { checkPermi } from '@/utils/permission'
import { useGadCompany } from '@/composables/gad/common/useGadCompany'

/**
 * GAD-04 会议管理 - 会议费用登记页（菜单组件 gad/meeting/expense/index）。
 *
 * - 分页查询、详情、新增、编辑（含明细整单替换）、明细维护、提交、确认、驳回、取消全端点覆盖；
 * - 状态机：DRAFT/REJECTED 可编辑与维护明细；DRAFT/REJECTED 可提交；SUBMITTED 可确认/驳回；
 *   DRAFT/SUBMITTED/REJECTED 可取消（驳回/取消原因必填）；确认人不得为登记人；
 * - 归集状态为 SYNCED（已归集）或 REVERSED（已冲销）时禁止一切编辑与流转；
 * - 费用登记编号由后端自动发号（GAD_ME）、明细金额必填且 >= 0（允许 0 元）。
 */
const props = defineProps<{ companyId?: string | number }>()
const { companyId: companyKey } = useGadCompany(() => props.companyId)

const PERM = {
  list: 'gad:meeting:expense:list',
  query: 'gad:meeting:expense:query',
  add: 'gad:meeting:expense:add',
  edit: 'gad:meeting:expense:edit',
  submit: 'gad:meeting:expense:submit',
  confirm: 'gad:meeting:expense:confirm',
  reject: 'gad:meeting:expense:reject',
  cancel: 'gad:meeting:expense:cancel',
  line: 'gad:meeting:expense:line'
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

function isPositiveId(value: string): boolean {
  return /^[1-9]\d*$/.test(value.trim())
}

function positiveIdRule(label: string, required: boolean): FormItemRule {
  return {
    validator: (_rule: unknown, value: unknown, callback: (error?: string | Error) => void): void => {
      const text = value === null || value === undefined ? '' : String(value).trim()
      if (text === '') {
        if (required) {
          callback(new Error(`请输入${label}`))
        } else {
          callback()
        }
        return
      }
      if (!/^[1-9]\d*$/.test(text)) {
        callback(new Error(`${label}必须为正整数`))
        return
      }
      callback()
    },
    trigger: 'blur'
  }
}

function requiredTrimmedRule(message: string): FormItemRule {
  return {
    validator: (_rule: unknown, value: unknown, callback: (error?: string | Error) => void): void => {
      const text = value === null || value === undefined ? '' : String(value).trim()
      if (text === '') {
        callback(new Error(message))
        return
      }
      callback()
    },
    trigger: 'blur'
  }
}

function numberRule(label: string, required: boolean): FormItemRule {
  return {
    validator: (_rule: unknown, value: unknown, callback: (error?: string | Error) => void): void => {
      if (value === null || value === undefined || value === '') {
        if (required) {
          callback(new Error(`请输入${label}`))
        } else {
          callback()
        }
        return
      }
      const num = Number(value)
      if (Number.isNaN(num)) {
        callback(new Error(`${label}必须为数字`))
        return
      }
      if (num < 0) {
        callback(new Error(`${label}不能小于 0`))
        return
      }
      callback()
    },
    trigger: ['blur', 'change']
  }
}

function decimalFromString(value?: string | null): number | undefined {
  if (value === null || value === undefined) return undefined
  const text = String(value).trim()
  if (text === '') return undefined
  const num = Number(text)
  return Number.isNaN(num) ? undefined : num
}

// ---------------------------------------------------------------- 列表查询

const loading = ref(false)
const rows = ref<MeetingExpenseVO[]>([])
const total = ref(0)

const query = reactive({
  meetingId: '',
  expenseType: '',
  registrationStatus: '',
  gad10CollectStatus: '',
  keyword: '',
  pageNum: 1,
  pageSize: 10
})

let listRequestSeq = 0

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
  const meetingId = query.meetingId.trim()
  if (meetingId !== '' && !isPositiveId(meetingId)) {
    ElMessage.warning('会议ID必须为正整数')
    return
  }
  const seq = listRequestSeq + 1
  listRequestSeq = seq
  loading.value = true
  try {
    const result = await listMeetingExpenses({
      companyId: companyKey.value,
      meetingId: meetingId || undefined,
      expenseType: query.expenseType || undefined,
      registrationStatus: query.registrationStatus || undefined,
      gad10CollectStatus: query.gad10CollectStatus || undefined,
      keyword: query.keyword.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    })
    if (seq !== listRequestSeq) return
    rows.value = result.rows
    total.value = result.total
    if (result.rows.length === 0 && result.total > 0 && query.pageNum > 1) {
      query.pageNum = Math.max(1, Math.ceil(result.total / query.pageSize))
      void getList()
    }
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
  query.meetingId = ''
  query.expenseType = ''
  query.registrationStatus = ''
  query.gad10CollectStatus = ''
  query.keyword = ''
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

// ---------------------------------------------------------------- 详情抽屉

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<MeetingExpenseVO | null>(null)
let detailRequestSeq = 0

async function openDetail(row: MeetingExpenseVO): Promise<void> {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.query)) {
    ElMessage.warning('缺少会议费用查看权限')
    return
  }
  detailVisible.value = true
  detail.value = row
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getMeetingExpense(row.id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

function handleDetailVisibleChange(value: boolean): void {
  detailVisible.value = value
  if (!value) {
    detailRequestSeq += 1
    detailLoading.value = false
    detail.value = null
  }
}

async function refreshDetail(id: string): Promise<void> {
  if (companyKey.value === '') return
  const seq = detailRequestSeq + 1
  detailRequestSeq = seq
  detailLoading.value = true
  try {
    const result = await getMeetingExpense(id, companyKey.value)
    if (seq !== detailRequestSeq) return
    detail.value = result
  } catch (error) {
    if (seq !== detailRequestSeq) return
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === detailRequestSeq) detailLoading.value = false
  }
}

// ---------------------------------------------------------------- 明细表单模型与校验

interface ExpenseLineFormModel {
  expenseItem: string
  expenseDescription: string
  quantity?: number
  unitCode: string
  unitPrice?: number
  amount?: number
  taxAmount?: number
  currencyCode: string
  sourceServiceLineId: string
}

function newLineForm(currency: string): ExpenseLineFormModel {
  return {
    expenseItem: '',
    expenseDescription: '',
    quantity: undefined,
    unitCode: '',
    unitPrice: undefined,
    amount: undefined,
    taxAmount: undefined,
    currencyCode: currency.trim().toUpperCase() || 'CNY',
    sourceServiceLineId: ''
  }
}

function toLineForm(line: MeetingExpenseLineVO): ExpenseLineFormModel {
  return {
    expenseItem: line.expenseItem ?? '',
    expenseDescription: line.expenseDescription ?? '',
    quantity: decimalFromString(line.quantity),
    unitCode: line.unitCode ?? '',
    unitPrice: decimalFromString(line.unitPrice),
    amount: decimalFromString(line.amount),
    taxAmount: decimalFromString(line.taxAmount),
    currencyCode: line.currencyCode ?? 'CNY',
    sourceServiceLineId: line.sourceServiceLineId ?? ''
  }
}

function validateLine(line: ExpenseLineFormModel, fallbackCurrency: string, index: number): string | null {
  const prefix = `第 ${index + 1} 行明细：`
  const item = line.expenseItem.trim()
  if (item === '') return `${prefix}请输入费用项目`
  if (item.length > EXPENSE_LINE_ITEM_MAX_LEN) {
    return `${prefix}费用项目不能超过 ${EXPENSE_LINE_ITEM_MAX_LEN} 个字符`
  }
  if (line.expenseDescription.trim().length > EXPENSE_LINE_DESCRIPTION_MAX_LEN) {
    return `${prefix}项目说明不能超过 ${EXPENSE_LINE_DESCRIPTION_MAX_LEN} 个字符`
  }
  if (line.quantity !== undefined && line.quantity < 0) return `${prefix}数量不能小于 0`
  if (line.unitCode.trim().length > EXPENSE_UNIT_CODE_MAX_LEN) {
    return `${prefix}单位不能超过 ${EXPENSE_UNIT_CODE_MAX_LEN} 个字符`
  }
  if (line.unitPrice !== undefined && line.unitPrice < 0) return `${prefix}单价不能小于 0`
  if (line.amount === undefined) return `${prefix}请输入明细金额`
  if (line.amount < 0) return `${prefix}明细金额不能小于 0`
  if (line.taxAmount !== undefined && line.taxAmount < 0) return `${prefix}税额不能小于 0`
  const currency = (line.currencyCode.trim() || fallbackCurrency.trim()).toUpperCase()
  if (currency === '') return `${prefix}请输入币种`
  if (currency.length > EXPENSE_CURRENCY_MAX_LEN) {
    return `${prefix}币种不能超过 ${EXPENSE_CURRENCY_MAX_LEN} 个字符`
  }
  const sourceId = line.sourceServiceLineId.trim()
  if (sourceId !== '' && !isPositiveId(sourceId)) return `${prefix}来源服务明细ID必须为正整数`
  return null
}

function validateLines(lines: ExpenseLineFormModel[], fallbackCurrency: string): string | null {
  for (let index = 0; index < lines.length; index += 1) {
    const message = validateLine(lines[index], fallbackCurrency, index)
    if (message !== null) return message
  }
  return null
}

function buildLinesPayload(
  lines: ExpenseLineFormModel[],
  fallbackCurrency: string
): MeetingExpenseLinePayload[] {
  return lines.map((line: ExpenseLineFormModel, index: number): MeetingExpenseLinePayload => ({
    lineNo: index + 1,
    expenseItem: line.expenseItem.trim(),
    expenseDescription: line.expenseDescription.trim() || undefined,
    quantity: line.quantity,
    unitCode: line.unitCode.trim() || undefined,
    unitPrice: line.unitPrice,
    amount: line.amount ?? 0,
    taxAmount: line.taxAmount,
    currencyCode: (line.currencyCode.trim() || fallbackCurrency.trim() || 'CNY').toUpperCase(),
    sourceServiceLineId: line.sourceServiceLineId.trim() || undefined
  }))
}

// ---------------------------------------------------------------- 新增 / 编辑费用

const formVisible = ref(false)
const formLoading = ref(false)
const formSubmitting = ref(false)
const formRef = ref<FormInstance>()
const editingId = ref<string | null>(null)
let formRequestSeq = 0

interface ExpenseFormModel {
  meetingId: string
  expenseType: string
  expenseDate: string
  expenseDescription: string
  supplierId: string
  quantity?: number
  unitPrice?: number
  amount?: number
  taxAmount?: number
  currencyCode: string
  exchangeRate?: number
  baseCurrencyAmount?: number
  costCenterId: string
  expenseCategoryId: string
  remark: string
  lines: ExpenseLineFormModel[]
}

const form = reactive<ExpenseFormModel>({
  meetingId: '',
  expenseType: '',
  expenseDate: '',
  expenseDescription: '',
  supplierId: '',
  quantity: undefined,
  unitPrice: undefined,
  amount: undefined,
  taxAmount: undefined,
  currencyCode: 'CNY',
  exchangeRate: undefined,
  baseCurrencyAmount: undefined,
  costCenterId: '',
  expenseCategoryId: '',
  remark: '',
  lines: []
})

const formRules: FormRules = {
  meetingId: [positiveIdRule('会议ID', true)],
  expenseType: [{ required: true, message: '请选择费用类型', trigger: 'change' }],
  expenseDate: [{ required: true, message: '请选择费用发生日期', trigger: 'change' }],
  expenseDescription: [
    { max: EXPENSE_DESCRIPTION_MAX_LEN, message: `费用说明不能超过 ${EXPENSE_DESCRIPTION_MAX_LEN} 个字符`, trigger: 'blur' }
  ],
  supplierId: [positiveIdRule('供应商ID', false)],
  amount: [numberRule('费用金额', true)],
  currencyCode: [
    requiredTrimmedRule('请输入币种'),
    { max: EXPENSE_CURRENCY_MAX_LEN, message: `币种不能超过 ${EXPENSE_CURRENCY_MAX_LEN} 个字符`, trigger: 'blur' }
  ],
  costCenterId: [positiveIdRule('成本中心ID', false)],
  expenseCategoryId: [positiveIdRule('费用类别ID', false)],
  remark: [
    { max: EXPENSE_REMARK_MAX_LEN, message: `备注不能超过 ${EXPENSE_REMARK_MAX_LEN} 个字符`, trigger: 'blur' }
  ]
}

function resetForm(): void {
  form.meetingId = ''
  form.expenseType = ''
  form.expenseDate = ''
  form.expenseDescription = ''
  form.supplierId = ''
  form.quantity = undefined
  form.unitPrice = undefined
  form.amount = undefined
  form.taxAmount = undefined
  form.currencyCode = 'CNY'
  form.exchangeRate = undefined
  form.baseCurrencyAmount = undefined
  form.costCenterId = ''
  form.expenseCategoryId = ''
  form.remark = ''
  form.lines = []
}

function applyDetailToForm(source: MeetingExpenseVO): void {
  form.meetingId = source.meetingId ?? ''
  form.expenseType = source.expenseType ?? ''
  form.expenseDate = source.expenseDate ?? ''
  form.expenseDescription = source.expenseDescription ?? ''
  form.supplierId = source.supplierId ?? ''
  form.quantity = decimalFromString(source.quantity)
  form.unitPrice = decimalFromString(source.unitPrice)
  form.amount = decimalFromString(source.amount)
  form.taxAmount = decimalFromString(source.taxAmount)
  form.currencyCode = source.currencyCode ?? 'CNY'
  form.exchangeRate = decimalFromString(source.exchangeRate)
  form.baseCurrencyAmount = decimalFromString(source.baseCurrencyAmount)
  form.costCenterId = source.costCenterId ?? ''
  form.expenseCategoryId = source.expenseCategoryId ?? ''
  form.remark = source.remark ?? ''
  form.lines = (source.lines ?? []).map((line: MeetingExpenseLineVO) => toLineForm(line))
}

function openCreateForm(): void {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.add)) {
    ElMessage.warning('缺少会议费用新增权限')
    return
  }
  formRequestSeq += 1
  formLoading.value = false
  editingId.value = null
  resetForm()
  formVisible.value = true
  formRef.value?.clearValidate()
}

async function openEditForm(row: MeetingExpenseVO): Promise<void> {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.edit)) {
    ElMessage.warning('缺少会议费用修改权限')
    return
  }
  if (!isExpenseEditable(row.registrationStatus)) {
    ElMessage.warning('仅草稿（DRAFT）或已驳回（REJECTED）状态的会议费用允许编辑')
    return
  }
  if (isExpenseCollectLocked(row.gad10CollectStatus)) {
    ElMessage.warning('会议费用已归集或已冲销，不允许编辑')
    return
  }
  editingId.value = row.id
  resetForm()
  formVisible.value = true
  formRef.value?.clearValidate()
  const seq = formRequestSeq + 1
  formRequestSeq = seq
  formLoading.value = true
  try {
    const result = await getMeetingExpense(row.id, companyKey.value)
    if (seq !== formRequestSeq) return
    applyDetailToForm(result)
  } catch (error) {
    if (seq !== formRequestSeq) return
    formVisible.value = false
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === formRequestSeq) formLoading.value = false
  }
}

function handleFormVisibleChange(value: boolean): void {
  formVisible.value = value
  if (!value) {
    formRequestSeq += 1
    formLoading.value = false
    editingId.value = null
    formRef.value?.clearValidate()
  }
}

function addFormLine(): void {
  form.lines.push(newLineForm(form.currencyCode))
}

function removeFormLine(index: number): void {
  form.lines.splice(index, 1)
}

async function submitForm(): Promise<void> {
  if (companyKey.value === '') return
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return
  const lineError = validateLines(form.lines, form.currencyCode)
  if (lineError !== null) {
    ElMessage.error(lineError)
    return
  }
  formSubmitting.value = true
  try {
    const payload = {
      companyId: companyKey.value,
      meetingId: form.meetingId.trim(),
      expenseType: form.expenseType,
      expenseDate: form.expenseDate,
      expenseDescription: form.expenseDescription.trim() || undefined,
      supplierId: form.supplierId.trim() || undefined,
      quantity: form.quantity,
      unitPrice: form.unitPrice,
      amount: form.amount ?? 0,
      taxAmount: form.taxAmount,
      currencyCode: form.currencyCode.trim().toUpperCase(),
      exchangeRate: form.exchangeRate,
      baseCurrencyAmount: form.baseCurrencyAmount,
      costCenterId: form.costCenterId.trim() || undefined,
      expenseCategoryId: form.expenseCategoryId.trim() || undefined,
      remark: form.remark.trim() || undefined,
      lines: buildLinesPayload(form.lines, form.currencyCode)
    }
    if (editingId.value !== null) {
      const id = editingId.value
      await updateMeetingExpense(id, payload)
      ElMessage.success('会议费用已更新')
      formVisible.value = false
      await getList()
      if (detailVisible.value && detail.value && detail.value.id === id) {
        await refreshDetail(id)
      }
    } else {
      await createMeetingExpense(payload)
      ElMessage.success('会议费用已创建')
      formVisible.value = false
      await getList()
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    formSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 明细维护对话框

const lineVisible = ref(false)
const lineLoading = ref(false)
const lineSubmitting = ref(false)
const lineRow = ref<MeetingExpenseVO | null>(null)
const lineFallbackCurrency = ref('CNY')
const lineForm = reactive<{ lines: ExpenseLineFormModel[] }>({ lines: [] })
let lineRequestSeq = 0

async function openLinesDialog(row: MeetingExpenseVO): Promise<void> {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.line)) {
    ElMessage.warning('缺少会议费用明细维护权限')
    return
  }
  if (!isExpenseEditable(row.registrationStatus)) {
    ElMessage.warning('仅草稿（DRAFT）或已驳回（REJECTED）状态的会议费用允许维护明细')
    return
  }
  if (isExpenseCollectLocked(row.gad10CollectStatus)) {
    ElMessage.warning('会议费用已归集或已冲销，不允许维护明细')
    return
  }
  lineRow.value = row
  lineFallbackCurrency.value = row.currencyCode ?? 'CNY'
  lineForm.lines = []
  lineVisible.value = true
  const seq = lineRequestSeq + 1
  lineRequestSeq = seq
  lineLoading.value = true
  try {
    const result = await getMeetingExpense(row.id, companyKey.value)
    if (seq !== lineRequestSeq) return
    lineRow.value = result
    lineFallbackCurrency.value = result.currencyCode ?? 'CNY'
    lineForm.lines = (result.lines ?? []).map((line: MeetingExpenseLineVO) => toLineForm(line))
  } catch (error) {
    if (seq !== lineRequestSeq) return
    lineVisible.value = false
    ElMessage.error(errorMessage(error))
  } finally {
    if (seq === lineRequestSeq) lineLoading.value = false
  }
}

function handleLineVisibleChange(value: boolean): void {
  lineVisible.value = value
  if (!value) {
    lineRequestSeq += 1
    lineLoading.value = false
    lineRow.value = null
    lineForm.lines = []
  }
}

function addDialogLine(): void {
  lineForm.lines.push(newLineForm(lineFallbackCurrency.value))
}

function removeDialogLine(index: number): void {
  lineForm.lines.splice(index, 1)
}

async function submitLines(): Promise<void> {
  if (companyKey.value === '') return
  if (!lineRow.value) return
  const lineError = validateLines(lineForm.lines, lineFallbackCurrency.value)
  if (lineError !== null) {
    ElMessage.error(lineError)
    return
  }
  lineSubmitting.value = true
  try {
    const id = lineRow.value.id
    await replaceMeetingExpenseLines(id, {
      companyId: companyKey.value,
      lines: buildLinesPayload(lineForm.lines, lineFallbackCurrency.value)
    })
    ElMessage.success('会议费用明细已更新')
    lineVisible.value = false
    await getList()
    if (detailVisible.value && detail.value && detail.value.id === id) {
      await refreshDetail(id)
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    lineSubmitting.value = false
  }
}

// ---------------------------------------------------------------- 提交 / 确认 / 驳回 / 取消

async function handleSubmitExpense(row: MeetingExpenseVO): Promise<void> {
  if (companyKey.value === '') return
  if (!hasPermission(PERM.submit)) {
    ElMessage.warning('缺少会议费用提交权限')
    return
  }
  if (!canSubmitExpense(row.registrationStatus)) {
    ElMessage.warning('仅草稿（DRAFT）或已驳回（REJECTED）状态的会议费用允许提交')
    return
  }
  if (isExpenseCollectLocked(row.gad10CollectStatus)) {
    ElMessage.warning('会议费用已归集或已冲销，不允许提交')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确认提交费用登记“${row.expenseNo || row.id}”？提交后进入待确认状态。`,
      '提交确认',
      { type: 'warning', confirmButtonText: '提交', cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  try {
    await submitMeetingExpense(row.id, { companyId: companyKey.value })
    ElMessage.success('会议费用已提交')
    await getList()
    if (detailVisible.value && detail.value && detail.value.id === row.id) {
      await refreshDetail(row.id)
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

type ExpenseActionType = 'confirm' | 'reject' | 'cancel'

const actionVisible = ref(false)
const actionType = ref<ExpenseActionType>('confirm')
const actionRow = ref<MeetingExpenseVO | null>(null)
const actionSubmitting = ref(false)
const actionRef = ref<FormInstance>()

const actionForm = reactive({
  reason: ''
})

const actionTitle = computed(() => {
  if (actionType.value === 'confirm') return '确认会议费用'
  if (actionType.value === 'reject') return '驳回会议费用'
  return '取消会议费用'
})

const actionAlert = computed(() => {
  if (actionType.value === 'confirm') {
    return '仅已提交（SUBMITTED）状态可确认；确认人不得为登记人；已归集或已冲销的费用禁止流转。'
  }
  if (actionType.value === 'reject') {
    return '仅已提交（SUBMITTED）状态可驳回；驳回原因必填；驳回后可在草稿态修改并重新提交。'
  }
  return '草稿/已提交/已驳回状态可取消；取消原因必填；已归集或已冲销的费用禁止取消。'
})

const actionRules = computed<FormRules>(() => {
  if (actionType.value === 'confirm') {
    return {
      reason: [
        { max: EXPENSE_REASON_MAX_LEN, message: `确认说明不能超过 ${EXPENSE_REASON_MAX_LEN} 个字符`, trigger: 'blur' }
      ]
    }
  }
  const label = actionType.value === 'reject' ? '驳回原因' : '取消原因'
  return {
    reason: [
      requiredTrimmedRule(`请输入${label}`),
      { max: EXPENSE_REASON_MAX_LEN, message: `${label}不能超过 ${EXPENSE_REASON_MAX_LEN} 个字符`, trigger: 'blur' }
    ]
  }
})

function actionPermission(type: ExpenseActionType): string {
  if (type === 'confirm') return PERM.confirm
  if (type === 'reject') return PERM.reject
  return PERM.cancel
}

function openAction(row: MeetingExpenseVO, type: ExpenseActionType): void {
  if (companyKey.value === '') return
  if (!hasPermission(actionPermission(type))) {
    ElMessage.warning(`缺少会议费用${actionTitle.value}权限`)
    return
  }
  if (type === 'confirm' && !canConfirmExpense(row.registrationStatus)) {
    ElMessage.warning('仅已提交（SUBMITTED）状态的会议费用允许确认')
    return
  }
  if (type === 'reject' && !canRejectExpense(row.registrationStatus)) {
    ElMessage.warning('仅已提交（SUBMITTED）状态的会议费用允许驳回')
    return
  }
  if (type === 'cancel' && !canCancelExpense(row.registrationStatus)) {
    ElMessage.warning('当前状态不允许取消会议费用')
    return
  }
  if (isExpenseCollectLocked(row.gad10CollectStatus)) {
    ElMessage.warning('会议费用已归集或已冲销，不允许流转')
    return
  }
  actionRow.value = row
  actionType.value = type
  actionForm.reason = ''
  actionVisible.value = true
  actionRef.value?.clearValidate()
}

function handleActionVisibleChange(value: boolean): void {
  actionVisible.value = value
  if (!value) {
    actionRow.value = null
    actionRef.value?.clearValidate()
  }
}

async function submitAction(): Promise<void> {
  if (companyKey.value === '') return
  if (!actionRow.value) return
  const valid = await actionRef.value?.validate().catch(() => false)
  if (!valid) return
  actionSubmitting.value = true
  try {
    const id = actionRow.value.id
    if (actionType.value === 'confirm') {
      await confirmMeetingExpense(id, {
        companyId: companyKey.value,
        reason: actionForm.reason.trim() || undefined
      })
      ElMessage.success('会议费用已确认')
    } else if (actionType.value === 'reject') {
      await rejectMeetingExpense(id, {
        companyId: companyKey.value,
        reason: actionForm.reason
      })
      ElMessage.success('会议费用已驳回')
    } else {
      await cancelMeetingExpense(id, {
        companyId: companyKey.value,
        reason: actionForm.reason
      })
      ElMessage.success('会议费用已取消')
    }
    actionVisible.value = false
    await getList()
    if (detailVisible.value && detail.value && detail.value.id === id) {
      await refreshDetail(id)
    }
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    actionSubmitting.value = false
  }
}

const canShowActionColumn = computed(() => {
  return (
    hasPermission(PERM.query) ||
    hasPermission(PERM.edit) ||
    hasPermission(PERM.line) ||
    hasPermission(PERM.submit) ||
    hasPermission(PERM.confirm) ||
    hasPermission(PERM.reject) ||
    hasPermission(PERM.cancel)
  )
})

function handleRowEdit(row: MeetingExpenseVO): void {
  void openEditForm(row)
}

function handleRowLines(row: MeetingExpenseVO): void {
  void openLinesDialog(row)
}

function handleRowSubmit(row: MeetingExpenseVO): void {
  void handleSubmitExpense(row)
}

function handleRowConfirm(row: MeetingExpenseVO): void {
  openAction(row, 'confirm')
}

function handleRowReject(row: MeetingExpenseVO): void {
  openAction(row, 'reject')
}

function handleRowCancel(row: MeetingExpenseVO): void {
  openAction(row, 'cancel')
}

watch(companyKey, (value: string, previous: string) => {
  if (value === previous) return
  detailVisible.value = false
  detail.value = null
  detailRequestSeq += 1
  detailLoading.value = false
  formVisible.value = false
  editingId.value = null
  formRequestSeq += 1
  formLoading.value = false
  lineVisible.value = false
  lineRow.value = null
  lineRequestSeq += 1
  lineLoading.value = false
  lineForm.lines = []
  actionVisible.value = false
  actionRow.value = null
  listRequestSeq += 1
  loading.value = false
  rows.value = []
  total.value = 0
  query.pageNum = 1
  if (value === '') return
  void getList()
})

onMounted(() => {
  void getList()
})
</script>

<template>
  <div class="meeting-expense-page app-container">

    <el-card shadow="never" class="meeting-expense-page__filter">
      <el-form :inline="true" :model="query" @submit.prevent="handleQuery">
        <el-form-item label="会议ID">
          <el-input
            v-model="query.meetingId"
            clearable
            maxlength="19"
            placeholder="会议ID"
            style="width: 160px"
            @keyup.enter="handleQuery"
          />
        </el-form-item>
        <el-form-item label="费用类型">
          <el-select v-model="query.expenseType" clearable placeholder="全部" style="width: 170px">
            <el-option
              v-for="item in MEETING_EXPENSE_TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="登记状态">
          <el-select v-model="query.registrationStatus" clearable placeholder="全部" style="width: 180px">
            <el-option
              v-for="item in MEETING_EXPENSE_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="归集状态">
          <el-select v-model="query.gad10CollectStatus" clearable placeholder="全部" style="width: 190px">
            <el-option
              v-for="item in MEETING_EXPENSE_COLLECT_STATUS_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="关键字">
          <el-input
            v-model="query.keyword"
            clearable
            maxlength="100"
            placeholder="费用登记编号/费用说明"
            style="width: 210px"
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
        <div class="meeting-expense-page__toolbar">
          <span class="meeting-expense-page__title">会议费用登记</span>
          <div>
            <el-button
              v-if="hasPermission(PERM.add)"
              type="primary"
              :disabled="companyKey === ''"
              @click="openCreateForm"
            >
              新增费用
            </el-button>
            <el-button :loading="loading" @click="getList">刷新</el-button>
          </div>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" border stripe row-key="id" empty-text="暂无会议费用登记">
        <el-table-column label="费用登记编号" prop="expenseNo" min-width="160" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.expenseNo || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="会议ID" prop="meetingId" min-width="100" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.meetingId || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="费用类型" width="100">
          <template #default="{ row }">
            {{ expenseTypeLabel(row.expenseType) }}
          </template>
        </el-table-column>
        <el-table-column label="费用日期" width="120">
          <template #default="{ row }">
            {{ row.expenseDate || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="费用说明" prop="expenseDescription" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.expenseDescription || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="费用金额" prop="amount" min-width="110" align="right">
          <template #default="{ row }">
            {{ row.amount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="税额" prop="taxAmount" min-width="100" align="right">
          <template #default="{ row }">
            {{ row.taxAmount ?? '—' }}
          </template>
        </el-table-column>
        <el-table-column label="币种" prop="currencyCode" width="80">
          <template #default="{ row }">
            {{ row.currencyCode || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="登记状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="expenseRegistrationStatusTagType(row.registrationStatus)" size="small">
              {{ expenseRegistrationStatusLabel(row.registrationStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="归集状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="expenseCollectStatusTagType(row.gad10CollectStatus)" size="small">
              {{ expenseCollectStatusLabel(row.gad10CollectStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="登记人" prop="registeredBy" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            <GadRefLabel kind="person" :value="row.registeredBy" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="确认人" prop="confirmedBy" min-width="110" show-overflow-tooltip>
          <template #default="{ row }">
            <GadRefLabel kind="person" :value="row.confirmedBy" :company-id="companyKey" />
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="165">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column v-if="canShowActionColumn" label="操作" width="360" fixed="right">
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
              v-if="
                hasPermission(PERM.edit) &&
                isExpenseEditable(row.registrationStatus) &&
                !isExpenseCollectLocked(row.gad10CollectStatus)
              "
              link
              type="primary"
              size="small"
              @click="handleRowEdit(row)"
            >
              编辑
            </el-button>
            <el-button
              v-if="
                hasPermission(PERM.line) &&
                isExpenseEditable(row.registrationStatus) &&
                !isExpenseCollectLocked(row.gad10CollectStatus)
              "
              link
              type="primary"
              size="small"
              @click="handleRowLines(row)"
            >
              维护明细
            </el-button>
            <el-button
              v-if="
                hasPermission(PERM.submit) &&
                canSubmitExpense(row.registrationStatus) &&
                !isExpenseCollectLocked(row.gad10CollectStatus)
              "
              link
              type="success"
              size="small"
              @click="handleRowSubmit(row)"
            >
              提交
            </el-button>
            <el-button
              v-if="
                hasPermission(PERM.confirm) &&
                canConfirmExpense(row.registrationStatus) &&
                !isExpenseCollectLocked(row.gad10CollectStatus)
              "
              link
              type="success"
              size="small"
              @click="handleRowConfirm(row)"
            >
              确认
            </el-button>
            <el-button
              v-if="
                hasPermission(PERM.reject) &&
                canRejectExpense(row.registrationStatus) &&
                !isExpenseCollectLocked(row.gad10CollectStatus)
              "
              link
              type="danger"
              size="small"
              @click="handleRowReject(row)"
            >
              驳回
            </el-button>
            <el-button
              v-if="
                hasPermission(PERM.cancel) &&
                canCancelExpense(row.registrationStatus) &&
                !isExpenseCollectLocked(row.gad10CollectStatus)
              "
              link
              type="warning"
              size="small"
              @click="handleRowCancel(row)"
            >
              取消
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="meeting-expense-page__pagination">
        <el-pagination
          :current-page="query.pageNum"
          :page-size="query.pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="total"
          background
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handlePageChange"
        />
      </div>
    </el-card>

    <!-- 详情抽屉 -->
    <el-drawer
      :model-value="detailVisible"
      title="会议费用详情"
      size="860px"
      append-to-body
      @update:model-value="handleDetailVisibleChange"
    >
      <div v-loading="detailLoading" class="meeting-expense-detail">
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="费用登记ID">
              {{ detail.id || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="费用登记编号">
              {{ detail.expenseNo || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="会议ID">
              {{ detail.meetingId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="费用类型">
              {{ expenseTypeLabel(detail.expenseType) }}
            </el-descriptions-item>
            <el-descriptions-item label="费用发生日期">
              {{ detail.expenseDate || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="供应商ID">
              {{ detail.supplierId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="数量">
              {{ detail.quantity ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="单价">
              {{ detail.unitPrice ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="费用金额">
              {{ detail.amount ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="税额">
              {{ detail.taxAmount ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="币种">
              {{ detail.currencyCode || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="汇率">
              {{ detail.exchangeRate ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="本位币金额">
              {{ detail.baseCurrencyAmount ?? '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="成本中心ID">
              {{ detail.costCenterId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="费用类别ID">
              {{ detail.expenseCategoryId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="登记状态">
              <el-tag :type="expenseRegistrationStatusTagType(detail.registrationStatus)" size="small">
                {{ expenseRegistrationStatusLabel(detail.registrationStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="登记人">
              <GadRefLabel kind="person" :value="detail.registeredBy" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="登记时间">
              {{ formatDateTime(detail.registeredAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="确认人">
              <GadRefLabel kind="person" :value="detail.confirmedBy" :company-id="companyKey" />
            </el-descriptions-item>
            <el-descriptions-item label="确认时间">
              {{ formatDateTime(detail.confirmedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="归集状态">
              <el-tag :type="expenseCollectStatusTagType(detail.gad10CollectStatus)" size="small">
                {{ expenseCollectStatusLabel(detail.gad10CollectStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="GAD-10 费用记录ID">
              {{ detail.gad10ExpenseId || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="归集同步时间">
              {{ formatDateTime(detail.gad10SyncedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="创建时间">
              {{ formatDateTime(detail.createdAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="更新时间">
              {{ formatDateTime(detail.updatedAt) }}
            </el-descriptions-item>
            <el-descriptions-item label="费用说明" :span="2">
              <span class="meeting-expense-detail__text">{{ detail.expenseDescription || '—' }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="备注" :span="2">
              <span class="meeting-expense-detail__text">{{ detail.remark || '—' }}</span>
            </el-descriptions-item>
          </el-descriptions>

          <div class="meeting-expense-detail__lines">
            <div class="meeting-expense-detail__lines-title">费用明细</div>
            <el-table :data="detail.lines || []" border stripe empty-text="暂无费用明细">
              <el-table-column label="行号" prop="lineNo" width="70" align="center">
                <template #default="{ row }">
                  {{ row.lineNo ?? '—' }}
                </template>
              </el-table-column>
              <el-table-column label="费用项目" prop="expenseItem" min-width="130" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ row.expenseItem || '—' }}
                </template>
              </el-table-column>
              <el-table-column label="项目说明" prop="expenseDescription" min-width="160" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ row.expenseDescription || '—' }}
                </template>
              </el-table-column>
              <el-table-column label="数量" prop="quantity" width="90" align="right">
                <template #default="{ row }">
                  {{ row.quantity ?? '—' }}
                </template>
              </el-table-column>
              <el-table-column label="单位" prop="unitCode" width="80">
                <template #default="{ row }">
                  {{ row.unitCode || '—' }}
                </template>
              </el-table-column>
              <el-table-column label="单价" prop="unitPrice" width="100" align="right">
                <template #default="{ row }">
                  {{ row.unitPrice ?? '—' }}
                </template>
              </el-table-column>
              <el-table-column label="金额" prop="amount" width="100" align="right">
                <template #default="{ row }">
                  {{ row.amount ?? '—' }}
                </template>
              </el-table-column>
              <el-table-column label="税额" prop="taxAmount" width="90" align="right">
                <template #default="{ row }">
                  {{ row.taxAmount ?? '—' }}
                </template>
              </el-table-column>
              <el-table-column label="币种" prop="currencyCode" width="80">
                <template #default="{ row }">
                  {{ row.currencyCode || '—' }}
                </template>
              </el-table-column>
              <el-table-column label="来源服务明细ID" prop="sourceServiceLineId" min-width="120" show-overflow-tooltip>
                <template #default="{ row }">
                  {{ row.sourceServiceLineId || '—' }}
                </template>
              </el-table-column>
            </el-table>
          </div>
        </template>
        <el-empty v-else :image-size="72" description="暂无详情数据" />
      </div>
      <template #footer>
        <div class="meeting-expense-detail__footer">
          <el-button @click="handleDetailVisibleChange(false)">关 闭</el-button>
        </div>
      </template>
    </el-drawer>

    <!-- 新增 / 编辑费用抽屉 -->
    <el-drawer
      :model-value="formVisible"
      :title="editingId === null ? '新增会议费用' : '编辑会议费用'"
      size="1080px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleFormVisibleChange"
    >
      <div v-loading="formLoading">
        <el-alert
          type="info"
          :closable="false"
          show-icon
          class="meeting-expense-form__tip"
          title="费用登记编号由系统自动发放；仅草稿（DRAFT）/已驳回（REJECTED）且未归集/未冲销的费用允许编辑；编辑时不允许变更所属会议；明细随主档整单替换。"
        />
        <el-form ref="formRef" :model="form" :rules="formRules" label-width="120px">
          <el-row :gutter="12">
            <el-col :span="12">
              <el-form-item label="会议ID" prop="meetingId">
                <el-input
                  v-model="form.meetingId"
                  maxlength="19"
                  :disabled="editingId !== null"
                  placeholder="请输入正式会议ID"
                />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="费用类型" prop="expenseType">
                <el-select v-model="form.expenseType" placeholder="请选择费用类型" style="width: 100%">
                  <el-option
                    v-for="item in MEETING_EXPENSE_TYPE_OPTIONS"
                    :key="item.value"
                    :label="item.label"
                    :value="item.value"
                  />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="费用发生日期" prop="expenseDate">
                <el-date-picker
                  v-model="form.expenseDate"
                  type="date"
                  value-format="YYYY-MM-DD"
                  format="YYYY-MM-DD"
                  placeholder="请选择费用发生日期"
                  style="width: 100%"
                />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="供应商ID" prop="supplierId">
                <el-input v-model="form.supplierId" maxlength="19" clearable placeholder="可选，供应商ID" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="数量" prop="quantity">
                <el-input-number
                  v-model="form.quantity"
                  :min="0"
                  :precision="2"
                  :controls="false"
                  placeholder="可选，>= 0"
                  style="width: 100%"
                />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="单价" prop="unitPrice">
                <el-input-number
                  v-model="form.unitPrice"
                  :min="0"
                  :precision="2"
                  :controls="false"
                  placeholder="可选，>= 0"
                  style="width: 100%"
                />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="费用金额" prop="amount">
                <el-input-number
                  v-model="form.amount"
                  :min="0"
                  :precision="2"
                  :controls="false"
                  placeholder="必填，>= 0（允许 0 元）"
                  style="width: 100%"
                />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="税额" prop="taxAmount">
                <el-input-number
                  v-model="form.taxAmount"
                  :min="0"
                  :precision="2"
                  :controls="false"
                  placeholder="可选，>= 0"
                  style="width: 100%"
                />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="币种" prop="currencyCode">
                <el-input
                  v-model="form.currencyCode"
                  maxlength="8"
                  placeholder="必填，如 CNY（后端自动转大写）"
                />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="汇率" prop="exchangeRate">
                <el-input-number
                  v-model="form.exchangeRate"
                  :min="0"
                  :precision="4"
                  :controls="false"
                  placeholder="可选，>= 0"
                  style="width: 100%"
                />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="本位币金额" prop="baseCurrencyAmount">
                <el-input-number
                  v-model="form.baseCurrencyAmount"
                  :min="0"
                  :precision="2"
                  :controls="false"
                  placeholder="可选，>= 0"
                  style="width: 100%"
                />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="成本中心ID" prop="costCenterId">
                <el-input v-model="form.costCenterId" maxlength="19" clearable placeholder="可选，成本中心ID" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="费用类别ID" prop="expenseCategoryId">
                <el-input v-model="form.expenseCategoryId" maxlength="19" clearable placeholder="可选，费用类别ID" />
              </el-form-item>
            </el-col>
            <el-col :span="24">
              <el-form-item label="费用说明" prop="expenseDescription">
                <el-input
                  v-model="form.expenseDescription"
                  type="textarea"
                  :rows="2"
                  :maxlength="EXPENSE_DESCRIPTION_MAX_LEN"
                  show-word-limit
                  placeholder="可选，费用说明"
                />
              </el-form-item>
            </el-col>
            <el-col :span="24">
              <el-form-item label="备注" prop="remark">
                <el-input
                  v-model="form.remark"
                  type="textarea"
                  :rows="2"
                  :maxlength="EXPENSE_REMARK_MAX_LEN"
                  show-word-limit
                  placeholder="可选，备注"
                />
              </el-form-item>
            </el-col>
          </el-row>

          <div class="meeting-expense-form__lines">
            <div class="meeting-expense-form__lines-header">
              <span class="meeting-expense-form__lines-title">费用明细（整单替换，可留空）</span>
              <el-button type="primary" link @click="addFormLine">添加明细</el-button>
            </div>
            <el-table :data="form.lines" border size="small" empty-text="暂无费用明细">
              <el-table-column label="行号" width="60" align="center">
                <template #default="{ $index }">
                  {{ $index + 1 }}
                </template>
              </el-table-column>
              <el-table-column label="费用项目（必填）" min-width="150">
                <template #default="{ row }">
                  <el-input v-model="row.expenseItem" size="small" maxlength="200" placeholder="费用项目" />
                </template>
              </el-table-column>
              <el-table-column label="项目说明" min-width="170">
                <template #default="{ row }">
                  <el-input
                    v-model="row.expenseDescription"
                    size="small"
                    maxlength="1000"
                    placeholder="项目说明"
                  />
                </template>
              </el-table-column>
              <el-table-column label="数量" width="96">
                <template #default="{ row }">
                  <el-input-number
                    v-model="row.quantity"
                    size="small"
                    :min="0"
                    :precision="2"
                    :controls="false"
                    placeholder="数量"
                    style="width: 100%"
                  />
                </template>
              </el-table-column>
              <el-table-column label="单位" width="90">
                <template #default="{ row }">
                  <el-input v-model="row.unitCode" size="small" maxlength="32" placeholder="单位" />
                </template>
              </el-table-column>
              <el-table-column label="单价" width="100">
                <template #default="{ row }">
                  <el-input-number
                    v-model="row.unitPrice"
                    size="small"
                    :min="0"
                    :precision="2"
                    :controls="false"
                    placeholder="单价"
                    style="width: 100%"
                  />
                </template>
              </el-table-column>
              <el-table-column label="金额（必填）" width="104">
                <template #default="{ row }">
                  <el-input-number
                    v-model="row.amount"
                    size="small"
                    :min="0"
                    :precision="2"
                    :controls="false"
                    placeholder="金额"
                    style="width: 100%"
                  />
                </template>
              </el-table-column>
              <el-table-column label="税额" width="96">
                <template #default="{ row }">
                  <el-input-number
                    v-model="row.taxAmount"
                    size="small"
                    :min="0"
                    :precision="2"
                    :controls="false"
                    placeholder="税额"
                    style="width: 100%"
                  />
                </template>
              </el-table-column>
              <el-table-column label="币种（必填）" width="100">
                <template #default="{ row }">
                  <el-input v-model="row.currencyCode" size="small" maxlength="8" placeholder="CNY" />
                </template>
              </el-table-column>
              <el-table-column label="来源服务明细ID" width="130">
                <template #default="{ row }">
                  <el-input v-model="row.sourceServiceLineId" size="small" maxlength="19" placeholder="可选" />
                </template>
              </el-table-column>
              <el-table-column label="操作" width="70" align="center" fixed="right">
                <template #default="{ $index }">
                  <el-button link type="danger" size="small" @click="removeFormLine($index)">删除</el-button>
                </template>
              </el-table-column>
            </el-table>
            <div class="meeting-expense-form__lines-tip">
              明细行号按列表顺序自动编号；金额为空或为负数、费用项目为空将无法提交。
            </div>
          </div>
        </el-form>
      </div>
      <template #footer>
        <div class="meeting-expense-form__footer">
          <el-button :disabled="formSubmitting || formLoading" @click="handleFormVisibleChange(false)">取 消</el-button>
          <el-button type="primary" :loading="formSubmitting" :disabled="formLoading" @click="submitForm">确 定</el-button>
        </div>
      </template>
    </el-drawer>

    <!-- 明细维护对话框 -->
    <el-dialog
      :model-value="lineVisible"
      title="维护会议费用明细"
      width="1180px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleLineVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="meeting-expense-lines__tip"
        title="整单替换该费用的全部明细（可清空）；仅草稿/已驳回且未归集/未冲销的费用允许维护；来源服务明细ID仅做只读引用校验。"
      />
      <div v-if="lineRow" class="meeting-expense-lines__summary">
        费用登记：{{ lineRow.expenseNo || lineRow.id }}（{{ expenseRegistrationStatusLabel(lineRow.registrationStatus) }} /
        {{ expenseCollectStatusLabel(lineRow.gad10CollectStatus) }}）
      </div>
      <div class="meeting-expense-lines__toolbar">
        <el-button type="primary" link @click="addDialogLine">添加明细</el-button>
      </div>
      <div v-loading="lineLoading">
        <el-table :data="lineForm.lines" border size="small" empty-text="暂无费用明细">
          <el-table-column label="行号" width="60" align="center">
            <template #default="{ $index }">
              {{ $index + 1 }}
            </template>
          </el-table-column>
          <el-table-column label="费用项目（必填）" min-width="150">
            <template #default="{ row }">
              <el-input v-model="row.expenseItem" size="small" maxlength="200" placeholder="费用项目" />
            </template>
          </el-table-column>
          <el-table-column label="项目说明" min-width="170">
            <template #default="{ row }">
              <el-input v-model="row.expenseDescription" size="small" maxlength="1000" placeholder="项目说明" />
            </template>
          </el-table-column>
          <el-table-column label="数量" width="96">
            <template #default="{ row }">
              <el-input-number
                v-model="row.quantity"
                size="small"
                :min="0"
                :precision="2"
                :controls="false"
                placeholder="数量"
                style="width: 100%"
              />
            </template>
          </el-table-column>
          <el-table-column label="单位" width="90">
            <template #default="{ row }">
              <el-input v-model="row.unitCode" size="small" maxlength="32" placeholder="单位" />
            </template>
          </el-table-column>
          <el-table-column label="单价" width="100">
            <template #default="{ row }">
              <el-input-number
                v-model="row.unitPrice"
                size="small"
                :min="0"
                :precision="2"
                :controls="false"
                placeholder="单价"
                style="width: 100%"
              />
            </template>
          </el-table-column>
          <el-table-column label="金额（必填）" width="104">
            <template #default="{ row }">
              <el-input-number
                v-model="row.amount"
                size="small"
                :min="0"
                :precision="2"
                :controls="false"
                placeholder="金额"
                style="width: 100%"
              />
            </template>
          </el-table-column>
          <el-table-column label="税额" width="96">
            <template #default="{ row }">
              <el-input-number
                v-model="row.taxAmount"
                size="small"
                :min="0"
                :precision="2"
                :controls="false"
                placeholder="税额"
                style="width: 100%"
              />
            </template>
          </el-table-column>
          <el-table-column label="币种（必填）" width="100">
            <template #default="{ row }">
              <el-input v-model="row.currencyCode" size="small" maxlength="8" placeholder="CNY" />
            </template>
          </el-table-column>
          <el-table-column label="来源服务明细ID" width="130">
            <template #default="{ row }">
              <el-input v-model="row.sourceServiceLineId" size="small" maxlength="19" placeholder="可选" />
            </template>
          </el-table-column>
          <el-table-column label="操作" width="70" align="center" fixed="right">
            <template #default="{ $index }">
              <el-button link type="danger" size="small" @click="removeDialogLine($index)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
      <template #footer>
        <div class="meeting-expense-lines__footer">
          <el-button :disabled="lineSubmitting || lineLoading" @click="handleLineVisibleChange(false)">取 消</el-button>
          <el-button type="primary" :loading="lineSubmitting" :disabled="lineLoading" @click="submitLines">确 定</el-button>
        </div>
      </template>
    </el-dialog>

    <!-- 动作对话框（确认 / 驳回 / 取消） -->
    <el-dialog
      :model-value="actionVisible"
      :title="actionTitle"
      width="560px"
      append-to-body
      :close-on-click-modal="false"
      @update:model-value="handleActionVisibleChange"
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="meeting-expense-action__tip"
        :title="actionAlert"
      />
      <el-form ref="actionRef" :model="actionForm" :rules="actionRules" label-width="100px">
        <el-form-item v-if="actionRow" label="费用登记">
          <span>
            {{ actionRow.expenseNo || actionRow.id }}（{{ expenseRegistrationStatusLabel(actionRow.registrationStatus) }} /
            {{ expenseCollectStatusLabel(actionRow.gad10CollectStatus) }}）
          </span>
        </el-form-item>
        <el-form-item :label="actionType === 'confirm' ? '确认说明' : actionType === 'reject' ? '驳回原因' : '取消原因'" prop="reason">
          <el-input
            v-model="actionForm.reason"
            type="textarea"
            :rows="3"
            :maxlength="EXPENSE_REASON_MAX_LEN"
            show-word-limit
            :placeholder="
              actionType === 'confirm'
                ? '可选，写入确认说明'
                : actionType === 'reject'
                  ? '必填，请输入驳回原因'
                  : '必填，请输入取消原因'
            "
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="meeting-expense-action__footer">
          <el-button :disabled="actionSubmitting" @click="handleActionVisibleChange(false)">取 消</el-button>
          <el-button type="primary" :loading="actionSubmitting" @click="submitAction">确 定</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.meeting-expense-page__alert {
  margin-bottom: 12px;
}

.meeting-expense-page__filter {
  margin-bottom: 12px;
}

.meeting-expense-page__filter :deep(.el-form-item) {
  margin-bottom: 12px;
  margin-right: 12px;
}

.meeting-expense-page__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.meeting-expense-page__title {
  font-size: 15px;
  font-weight: 600;
}

.meeting-expense-page__pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

.meeting-expense-detail__text {
  white-space: pre-wrap;
  word-break: break-word;
}

.meeting-expense-detail__lines {
  margin-top: 16px;
}

.meeting-expense-detail__lines-title,
.meeting-expense-form__lines-title {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 8px;
}

.meeting-expense-form__lines {
  margin-top: 8px;
}

.meeting-expense-form__lines-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.meeting-expense-form__lines-header .meeting-expense-form__lines-title {
  margin-bottom: 0;
}

.meeting-expense-form__lines-tip {
  margin-top: 8px;
  font-size: 12px;
  color: #909399;
}

.meeting-expense-lines__summary {
  margin-bottom: 8px;
  color: #606266;
}

.meeting-expense-lines__toolbar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 8px;
}

.meeting-expense-detail__footer,
.meeting-expense-form__footer,
.meeting-expense-lines__footer,
.meeting-expense-action__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.meeting-expense-form__tip,
.meeting-expense-lines__tip,
.meeting-expense-action__tip {
  margin-bottom: 12px;
}
</style>
