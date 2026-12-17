import type { TagType } from '@/utils/gad/common/display'

export type ResourceLoanStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'BORROWED'
  | 'PARTIAL_RETURN'
  | 'RETURNED'
  | 'OVERDUE'
  | 'CANCELLED'
export type ResourceLoanLineStatus =
  | 'PENDING'
  | 'BORROWED'
  | 'PARTIAL_RETURN'
  | 'RETURNED'
  | 'OVERDUE'

export interface ResourceLoanQuery {
  companyId: string
  borrowerId?: string
  status?: ResourceLoanStatus | ''
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface ResourceLoanLineVO {
  id: string
  loanId: string
  lineNo: number | null
  resourceId: string
  allocationId: string | null
  loanQty: string | null
  returnedQty: string | null
  conditionBefore: string | null
  conditionAfter: string | null
  lineStatus: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface ResourceLoanVO {
  id: string
  companyId: string
  loanNo: string
  borrowerId: string | null
  borrowerDeptId: string | null
  loanPurpose: string | null
  expectedReturnAt: string | null
  actualReturnAt: string | null
  status: string
  submittedAt: string | null
  confirmedBy: string | null
  confirmedAt: string | null
  returnConfirmedBy: string | null
  returnConfirmedAt: string | null
  ruleVersion: number | null
  remark: string | null
  createdAt: string | null
  lines?: ResourceLoanLineVO[] | null
}

export interface ResourceLoanLinePayload {
  resourceId: string
  allocationId?: string | null
  loanQty?: number | null
  conditionBefore?: string | null
}

export interface ResourceLoanUpsertPayload {
  companyId: string
  borrowerDeptId?: string | null
  loanPurpose: string
  expectedReturnAt: string
  remark?: string | null
  ruleVersion?: number | null
  lines?: ResourceLoanLinePayload[]
}

export interface ResourceLoanActionPayload {
  reason?: string | null
}

export interface ResourceLoanReturnLinePayload {
  lineId: string
  returnQty: number | null
  conditionAfter?: string | null
}

export interface ResourceLoanReturnPayload {
  lines: ResourceLoanReturnLinePayload[]
}

export const LOAN_STATUS_OPTIONS: Array<{ value: ResourceLoanStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'SUBMITTED', label: '已提交' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'REJECTED', label: '已驳回' },
  { value: 'BORROWED', label: '借用中' },
  { value: 'PARTIAL_RETURN', label: '部分归还' },
  { value: 'RETURNED', label: '已归还' },
  { value: 'OVERDUE', label: '已逾期' },
  { value: 'CANCELLED', label: '已取消' }
]

export const LOAN_LINE_STATUS_OPTIONS: Array<{ value: ResourceLoanLineStatus; label: string }> = [
  { value: 'PENDING', label: '待借出' },
  { value: 'BORROWED', label: '借用中' },
  { value: 'PARTIAL_RETURN', label: '部分归还' },
  { value: 'RETURNED', label: '已归还' },
  { value: 'OVERDUE', label: '已逾期' }
]

export const LOAN_CANCELLABLE_STATUSES: string[] = ['DRAFT', 'SUBMITTED']
export const LOAN_RETURNABLE_STATUSES: string[] = ['BORROWED', 'PARTIAL_RETURN', 'OVERDUE']
export const LOAN_OVERDUEABLE_STATUSES: string[] = ['BORROWED', 'PARTIAL_RETURN']

const LOAN_STATUS_LABELS: Record<string, string> = {
  DRAFT: '草稿',
  SUBMITTED: '已提交',
  CONFIRMED: '已确认',
  REJECTED: '已驳回',
  BORROWED: '借用中',
  PARTIAL_RETURN: '部分归还',
  RETURNED: '已归还',
  OVERDUE: '已逾期',
  CANCELLED: '已取消'
}

const LOAN_LINE_STATUS_LABELS: Record<string, string> = {
  PENDING: '待借出',
  BORROWED: '借用中',
  PARTIAL_RETURN: '部分归还',
  RETURNED: '已归还',
  OVERDUE: '已逾期'
}

const LOAN_STATUS_TAG_TYPES: Record<string, TagType> = {
  DRAFT: 'info',
  SUBMITTED: 'warning',
  CONFIRMED: 'success',
  REJECTED: 'danger',
  BORROWED: 'success',
  PARTIAL_RETURN: 'warning',
  RETURNED: 'success',
  OVERDUE: 'danger',
  CANCELLED: 'info'
}

const LOAN_LINE_STATUS_TAG_TYPES: Record<string, TagType> = {
  PENDING: 'info',
  BORROWED: 'success',
  PARTIAL_RETURN: 'warning',
  RETURNED: 'success',
  OVERDUE: 'danger'
}

export function loanStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return LOAN_STATUS_LABELS[value] ?? value
}

export function loanStatusTagType(value?: string | null): TagType {
  if (!value) return 'info'
  return LOAN_STATUS_TAG_TYPES[value] ?? 'info'
}

export function loanLineStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return LOAN_LINE_STATUS_LABELS[value] ?? value
}

export function loanLineStatusTagType(value?: string | null): TagType {
  if (!value) return 'info'
  return LOAN_LINE_STATUS_TAG_TYPES[value] ?? 'info'
}
