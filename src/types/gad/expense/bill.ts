import type { TagType } from '@/utils/gad/common/display'

export type ExpenseType = 'DIRECT' | 'ALLOCATED' | 'ADJUSTMENT'
export type ExpenseBillStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'POSTED'
  | 'CLOSED'
export type ReviewResult = 'PENDING' | 'APPROVED' | 'REJECTED' | 'RETURNED'
export type FinanceStatus = 'NOT_SENT' | 'PENDING' | 'SUCCESS' | 'FAILED' | 'REVERSED'
export type ExpenseBillActionType =
  | 'submit'
  | 'approve'
  | 'reject'
  | 'return'
  | 'cancel'
  | 'post'
  | 'close'

export interface ExpenseBillQuery {
  pageNum: number
  pageSize: number
  companyId: string
  keyword?: string
  expenseType?: string
  expenseStatus?: string
  financeStatus?: string
  expenseCategoryId?: string
  sourceDomain?: string
  sourceBusinessType?: string
  sourceBusinessId?: string
  sourceEventId?: string
  departmentId?: string
  expenseDateFrom?: string
  expenseDateTo?: string
}

export interface ExpenseBillVO {
  id: string
  companyId?: string | null
  siteId?: string | null
  expenseNo?: string | null
  expenseTitle?: string | null
  expenseType?: ExpenseType | string | null
  sourceDomain?: string | null
  sourceBusinessType?: string | null
  sourceBusinessId?: string | null
  sourceBusinessNo?: string | null
  sourceLineId?: string | null
  sourceEventId?: string | null
  expenseCategoryId?: string | null
  expenseCategorySnapshot?: string | null
  expenseDate?: string | null
  accountingDate?: string | null
  departmentId?: string | null
  departmentName?: string | null
  responsibleEmployeeId?: string | null
  responsibleName?: string | null
  supplierId?: string | null
  supplierName?: string | null
  invoiceNo?: string | null
  invoiceDate?: string | null
  invoiceType?: string | null
  currencyCode?: string | null
  exchangeRate?: string | null
  netAmount?: string | null
  taxAmount?: string | null
  grossAmount?: string | null
  baseCurrencyCode?: string | null
  baseNetAmount?: string | null
  baseTaxAmount?: string | null
  baseGrossAmount?: string | null
  expenseDescription?: string | null
  expenseStatus: ExpenseBillStatus | string
  reviewResult?: ReviewResult | string | null
  reviewComment?: string | null
  reviewedBy?: string | null
  reviewedAt?: string | null
  confirmedBy?: string | null
  confirmedAt?: string | null
  financeStatus?: FinanceStatus | string | null
  financeDocumentNo?: string | null
  financePostedAt?: string | null
  version?: number | null
  createdBy?: string | null
  createdAt?: string | null
  updatedBy?: string | null
  updatedAt?: string | null
}

export interface ExpenseBillUpsertPayload {
  companyId: string
  siteId?: string | null
  expenseTitle: string
  expenseType: string
  sourceDomain: string
  sourceBusinessType: string
  sourceBusinessId?: string | null
  sourceBusinessNo?: string | null
  sourceLineId?: string | null
  sourceEventId?: string | null
  expenseCategoryId: string
  expenseDate: string
  accountingDate?: string | null
  departmentId?: string | null
  departmentName?: string | null
  responsibleEmployeeId?: string | null
  responsibleName?: string | null
  supplierId?: string | null
  supplierName?: string | null
  invoiceNo?: string | null
  invoiceDate?: string | null
  invoiceType?: string | null
  currencyCode: string
  exchangeRate?: number | null
  netAmount?: number | null
  taxAmount?: number | null
  grossAmount?: number | null
  baseCurrencyCode?: string | null
  baseNetAmount?: number | null
  baseTaxAmount?: number | null
  baseGrossAmount?: number | null
  expenseDescription?: string | null
  reason?: string | null
}

export interface ExpenseBillSourceQuery {
  companyId: string
  sourceDomain?: string | null
  sourceBusinessType?: string | null
  sourceBusinessId?: string | null
  sourceLineId?: string | null
  sourceEventId?: string | null
}

export interface ExpenseBillSourceCheckVO {
  companyId?: string | null
  sourceDomain?: string | null
  sourceBusinessType?: string | null
  sourceBusinessId?: string | null
  sourceLineId?: string | null
  sourceEventId?: string | null
  sourceKeyDuplicate?: boolean | null
  sourceEventDuplicate?: boolean | null
  duplicate?: boolean | null
}

export interface ExpenseBillActionPayload {
  id: string
  companyId: string
  reason?: string | null
  reviewComment?: string | null
  financeStatus?: string | null
  financeDocumentNo?: string | null
}

export const EXPENSE_TYPE_OPTIONS: Array<{ value: ExpenseType; label: string }> = [
  { value: 'DIRECT', label: '直接费用' },
  { value: 'ALLOCATED', label: '分摊费用' },
  { value: 'ADJUSTMENT', label: '调整费用' }
]

export const EXPENSE_BILL_STATUS_OPTIONS: Array<{ value: ExpenseBillStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'SUBMITTED', label: '已提交' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'REJECTED', label: '已驳回' },
  { value: 'CANCELLED', label: '已取消' },
  { value: 'POSTED', label: '已过账' },
  { value: 'CLOSED', label: '已关闭' }
]

export const REVIEW_RESULT_OPTIONS: Array<{ value: ReviewResult; label: string }> = [
  { value: 'PENDING', label: '待审核' },
  { value: 'APPROVED', label: '审核通过' },
  { value: 'REJECTED', label: '审核驳回' },
  { value: 'RETURNED', label: '已退回' }
]

export const FINANCE_STATUS_OPTIONS: Array<{ value: FinanceStatus; label: string }> = [
  { value: 'NOT_SENT', label: '未推送' },
  { value: 'PENDING', label: '待处理' },
  { value: 'SUCCESS', label: '处理成功' },
  { value: 'FAILED', label: '处理失败' },
  { value: 'REVERSED', label: '已冲销' }
]

export function expenseTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const hit = EXPENSE_TYPE_OPTIONS.find((item) => item.value === value)
  return hit ? hit.label : value
}

export function expenseTypeTagType(value?: string | null): TagType {
  switch (value) {
    case 'DIRECT':
      return 'success'
    case 'ALLOCATED':
      return 'warning'
    case 'ADJUSTMENT':
      return 'danger'
    default:
      return 'info'
  }
}

export function expenseBillStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const hit = EXPENSE_BILL_STATUS_OPTIONS.find((item) => item.value === value)
  return hit ? hit.label : value
}

export function expenseBillStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'CONFIRMED':
    case 'POSTED':
    case 'CLOSED':
      return 'success'
    case 'SUBMITTED':
      return 'warning'
    case 'REJECTED':
      return 'danger'
    default:
      return 'info'
  }
}

export function reviewResultLabel(value?: string | null): string {
  if (!value) return '—'
  const hit = REVIEW_RESULT_OPTIONS.find((item) => item.value === value)
  return hit ? hit.label : value
}

export function reviewResultTagType(value?: string | null): TagType {
  switch (value) {
    case 'APPROVED':
      return 'success'
    case 'REJECTED':
      return 'danger'
    case 'RETURNED':
      return 'warning'
    default:
      return 'info'
  }
}

export function financeStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const hit = FINANCE_STATUS_OPTIONS.find((item) => item.value === value)
  return hit ? hit.label : value
}

export function financeStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'SUCCESS':
      return 'success'
    case 'FAILED':
      return 'danger'
    case 'PENDING':
      return 'warning'
    default:
      return 'info'
  }
}

/** 仅草稿(DRAFT)状态的费用单允许修改。 */
export function canEditExpenseBill(status?: string | null): boolean {
  return status === 'DRAFT'
}

/** 仅草稿(DRAFT)状态允许提交。 */
export function canSubmitExpenseBill(status?: string | null): boolean {
  return status === 'DRAFT'
}

/** 仅已提交(SUBMITTED)状态允许审核通过、驳回或退回。 */
export function canReviewExpenseBill(status?: string | null): boolean {
  return status === 'SUBMITTED'
}

/** 草稿(DRAFT)、已提交(SUBMITTED)、已驳回(REJECTED)状态允许取消。 */
export function canCancelExpenseBill(status?: string | null): boolean {
  return status === 'DRAFT' || status === 'SUBMITTED' || status === 'REJECTED'
}

/** 仅已确认(CONFIRMED)状态允许过账。 */
export function canPostExpenseBill(status?: string | null): boolean {
  return status === 'CONFIRMED'
}

/** 仅已过账(POSTED)状态允许关闭。 */
export function canCloseExpenseBill(status?: string | null): boolean {
  return status === 'POSTED'
}

/** 原费用单处于已确认(CONFIRMED)/已过账(POSTED)/已关闭(CLOSED)时允许发起费用调整。 */
export function isAdjustableOriginalBill(status?: string | null): boolean {
  return status === 'CONFIRMED' || status === 'POSTED' || status === 'CLOSED'
}
