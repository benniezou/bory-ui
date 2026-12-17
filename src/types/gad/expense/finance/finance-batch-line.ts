import type { TagType } from '@/utils/gad/common/display'

export type FinanceBatchLineStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'REJECTED'

export interface ExpenseFinanceBatchLineQuery {
  companyId?: string | number | null
  batchId?: string | number | null
  expenseId?: string | number | null
  lineStatus?: string
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface ExpenseFinanceBatchLineVO {
  id: string
  batchId: string | null
  expenseId: string | null
  expenseNoSnapshot: string | null
  lineAmount: string | null
  currencyCode: string | null
  externalDocumentNo: string | null
  lineStatus: string | null
  errorCode: string | null
  errorMessage: string | null
  processedAt: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface ExpenseFinanceBatchLineAddPayload {
  companyId?: string | number | null
  batchId?: string | number | null
  expenseId?: string | number | null
  expenseNoSnapshot?: string | null
  lineAmount: string
  currencyCode: string
  reason?: string | null
}

export interface ExpenseFinanceBatchLineRemovePayload {
  companyId?: string | number | null
  reason?: string | null
}

export interface ExpenseFinanceBatchLineResultPayload {
  companyId?: string | number | null
  lineStatus: FinanceBatchLineStatus
  externalDocumentNo?: string | null
  errorCode?: string | null
  errorMessage?: string | null
  processedAt?: string | null
  reason?: string | null
}

export const FINANCE_BATCH_LINE_STATUS_OPTIONS: Array<{
  value: FinanceBatchLineStatus
  label: string
}> = [
  { value: 'PENDING', label: '待处理' },
  { value: 'SUCCESS', label: '成功' },
  { value: 'FAILED', label: '失败' },
  { value: 'REJECTED', label: '已拒绝' }
]

export const FINANCE_BATCH_LINE_RESULT_STATUS_OPTIONS: Array<{
  value: FinanceBatchLineStatus
  label: string
}> = FINANCE_BATCH_LINE_STATUS_OPTIONS

export const FINANCE_BATCH_LINE_TRANSITIONS: Record<
  FinanceBatchLineStatus,
  FinanceBatchLineStatus[]
> = {
  PENDING: ['SUCCESS', 'FAILED', 'REJECTED'],
  FAILED: ['PENDING', 'SUCCESS', 'REJECTED'],
  SUCCESS: [],
  REJECTED: []
}

export function financeBatchLineStatusLabel(value?: string | null): string {
  const normalized = (value ?? '').trim().toUpperCase()
  const matched = FINANCE_BATCH_LINE_STATUS_OPTIONS.find(
    (item: { value: FinanceBatchLineStatus; label: string }) => item.value === normalized
  )
  return matched ? matched.label : normalized || '—'
}

export function financeBatchLineStatusTagType(value?: string | null): TagType {
  const normalized = (value ?? '').trim().toUpperCase()
  if (normalized === 'SUCCESS') return 'success'
  if (normalized === 'FAILED') return 'danger'
  if (normalized === 'REJECTED') return 'warning'
  return 'info'
}

export function financeBatchLineNextStatuses(current?: string | null): FinanceBatchLineStatus[] {
  const normalized = (current ?? '').trim().toUpperCase() as FinanceBatchLineStatus
  return FINANCE_BATCH_LINE_TRANSITIONS[normalized] ?? []
}
