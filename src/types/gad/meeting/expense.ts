import type { TagType } from '@/utils/gad/common/display'

export type MeetingExpenseType =
  | 'VENUE'
  | 'CATERING'
  | 'TRANSPORT'
  | 'EQUIPMENT'
  | 'SUPPLIES'
  | 'SERVICE'
  | 'OTHER'

export type MeetingExpenseRegistrationStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'CANCELLED'

export type MeetingExpenseCollectStatus = 'PENDING' | 'SYNCED' | 'FAILED' | 'REVERSED'

export interface MeetingExpenseQuery {
  companyId: string
  meetingId?: string
  expenseType?: string
  registrationStatus?: string
  gad10CollectStatus?: string
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface MeetingExpenseLineVO {
  id: string
  expenseId?: string | null
  lineNo?: number | null
  expenseItem?: string | null
  expenseDescription?: string | null
  quantity?: string | null
  unitCode?: string | null
  unitPrice?: string | null
  amount?: string | null
  taxAmount?: string | null
  currencyCode?: string | null
  sourceServiceLineId?: string | null
  createdAt?: string | null
}

export interface MeetingExpenseVO {
  id: string
  companyId?: string | null
  expenseNo?: string | null
  meetingId?: string | null
  expenseType?: string | null
  expenseDate?: string | null
  expenseDescription?: string | null
  supplierId?: string | null
  quantity?: string | null
  unitPrice?: string | null
  amount?: string | null
  taxAmount?: string | null
  currencyCode?: string | null
  exchangeRate?: string | null
  baseCurrencyAmount?: string | null
  costCenterId?: string | null
  expenseCategoryId?: string | null
  registrationStatus?: string | null
  registeredBy?: string | null
  registeredAt?: string | null
  confirmedBy?: string | null
  confirmedAt?: string | null
  gad10CollectStatus?: string | null
  gad10ExpenseId?: string | null
  gad10SyncedAt?: string | null
  remark?: string | null
  createdAt?: string | null
  updatedAt?: string | null
  lines?: MeetingExpenseLineVO[] | null
}

export interface MeetingExpenseLinePayload {
  lineNo?: number
  expenseItem: string
  expenseDescription?: string
  quantity?: number
  unitCode?: string
  unitPrice?: number
  amount: number
  taxAmount?: number
  currencyCode: string
  sourceServiceLineId?: string
}

export interface MeetingExpenseUpsertPayload {
  companyId: string | number
  meetingId: string
  expenseType: string
  expenseDate: string
  expenseDescription?: string
  supplierId?: string
  quantity?: number
  unitPrice?: number
  amount: number
  taxAmount?: number
  currencyCode: string
  exchangeRate?: number
  baseCurrencyAmount?: number
  costCenterId?: string
  expenseCategoryId?: string
  remark?: string
  lines?: MeetingExpenseLinePayload[]
}

export interface MeetingExpenseLinesPayload {
  companyId: string | number
  lines: MeetingExpenseLinePayload[]
}

export interface MeetingExpenseSubmitPayload {
  companyId: string | number
}

export interface MeetingExpenseActionPayload {
  companyId: string | number
  reason?: string
}

export const MEETING_EXPENSE_TYPE_OPTIONS: Array<{
  value: MeetingExpenseType
  label: string
}> = [
  { value: 'VENUE', label: 'VENUE（场地）' },
  { value: 'CATERING', label: 'CATERING（餐饮）' },
  { value: 'TRANSPORT', label: 'TRANSPORT（交通）' },
  { value: 'EQUIPMENT', label: 'EQUIPMENT（设备）' },
  { value: 'SUPPLIES', label: 'SUPPLIES（物料）' },
  { value: 'SERVICE', label: 'SERVICE（服务）' },
  { value: 'OTHER', label: 'OTHER（其他）' }
]

export const MEETING_EXPENSE_STATUS_OPTIONS: Array<{
  value: MeetingExpenseRegistrationStatus
  label: string
}> = [
  { value: 'DRAFT', label: 'DRAFT（草稿）' },
  { value: 'SUBMITTED', label: 'SUBMITTED（已提交）' },
  { value: 'CONFIRMED', label: 'CONFIRMED（已确认）' },
  { value: 'REJECTED', label: 'REJECTED（已驳回）' },
  { value: 'CANCELLED', label: 'CANCELLED（已取消）' }
]

export const MEETING_EXPENSE_COLLECT_STATUS_OPTIONS: Array<{
  value: MeetingExpenseCollectStatus
  label: string
}> = [
  { value: 'PENDING', label: 'PENDING（待归集）' },
  { value: 'SYNCED', label: 'SYNCED（已归集）' },
  { value: 'FAILED', label: 'FAILED（归集失败）' },
  { value: 'REVERSED', label: 'REVERSED（已冲销）' }
]

export const EXPENSE_DESCRIPTION_MAX_LEN = 1000
export const EXPENSE_REMARK_MAX_LEN = 500
export const EXPENSE_LINE_ITEM_MAX_LEN = 200
export const EXPENSE_LINE_DESCRIPTION_MAX_LEN = 1000
export const EXPENSE_UNIT_CODE_MAX_LEN = 32
export const EXPENSE_CURRENCY_MAX_LEN = 8
export const EXPENSE_REASON_MAX_LEN = 1000

export function expenseTypeLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'VENUE') return '场地'
  if (value === 'CATERING') return '餐饮'
  if (value === 'TRANSPORT') return '交通'
  if (value === 'EQUIPMENT') return '设备'
  if (value === 'SUPPLIES') return '物料'
  if (value === 'SERVICE') return '服务'
  if (value === 'OTHER') return '其他'
  return value
}

export function expenseRegistrationStatusLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'DRAFT') return '草稿'
  if (value === 'SUBMITTED') return '已提交'
  if (value === 'CONFIRMED') return '已确认'
  if (value === 'REJECTED') return '已驳回'
  if (value === 'CANCELLED') return '已取消'
  return value
}

export function expenseRegistrationStatusTagType(value?: string | null): TagType {
  if (value === 'DRAFT') return 'info'
  if (value === 'SUBMITTED') return 'warning'
  if (value === 'CONFIRMED') return 'success'
  if (value === 'REJECTED') return 'danger'
  if (value === 'CANCELLED') return 'info'
  return 'info'
}

export function expenseCollectStatusLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'PENDING') return '待归集'
  if (value === 'SYNCED') return '已归集'
  if (value === 'FAILED') return '归集失败'
  if (value === 'REVERSED') return '已冲销'
  return value
}

export function expenseCollectStatusTagType(value?: string | null): TagType {
  if (value === 'PENDING') return 'info'
  if (value === 'SYNCED') return 'success'
  if (value === 'FAILED') return 'danger'
  if (value === 'REVERSED') return 'warning'
  return 'info'
}

export function isExpenseCollectLocked(collectStatus?: string | null): boolean {
  return collectStatus === 'SYNCED' || collectStatus === 'REVERSED'
}

export function isExpenseEditable(status?: string | null): boolean {
  return status === 'DRAFT' || status === 'REJECTED'
}

export function canSubmitExpense(status?: string | null): boolean {
  return status === 'DRAFT' || status === 'REJECTED'
}

export function canConfirmExpense(status?: string | null): boolean {
  return status === 'SUBMITTED'
}

export function canRejectExpense(status?: string | null): boolean {
  return status === 'SUBMITTED'
}

export function canCancelExpense(status?: string | null): boolean {
  return status === 'DRAFT' || status === 'SUBMITTED' || status === 'REJECTED'
}
