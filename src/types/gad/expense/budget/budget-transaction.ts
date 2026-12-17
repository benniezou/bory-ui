import type { TagType } from '@/utils/gad/common/display'

export type BudgetTransactionType =
  | 'RESERVE'
  | 'RELEASE'
  | 'ACTUAL'
  | 'ADJUSTMENT'
  | 'REVERSAL'

export interface ExpenseBudgetTransactionQuery {
  companyId?: string | number | null
  budgetId?: string | number | null
  transactionType?: string
  sourceBusinessType?: string
  sourceBusinessId?: string | number | null
  keyword?: string
  transactionDateFrom?: string | null
  transactionDateTo?: string | null
  pageNum: number
  pageSize: number
}

export interface ExpenseBudgetTransactionVO {
  id: string
  companyId: string | null
  budgetId: string | null
  transactionNo: string | null
  transactionType: string | null
  sourceBusinessType: string | null
  sourceBusinessId: string | null
  sourceLineId: string | null
  transactionAmount: string | null
  currencyCode: string | null
  transactionDate: string | null
  idempotencyKey: string | null
  remark: string | null
  createdAt: string | null
}

export interface ExpenseBudgetTransactionCreatePayload {
  companyId?: string | number | null
  budgetId?: string | number | null
  transactionType: BudgetTransactionType
  sourceBusinessType: string
  sourceBusinessId?: string | number | null
  sourceLineId?: string | number | null
  transactionAmount: string
  currencyCode: string
  transactionDate: string
  remark?: string | null
}

export const TRANSACTION_TYPE_OPTIONS: Array<{ value: BudgetTransactionType; label: string }> = [
  { value: 'RESERVE', label: '预算预占' },
  { value: 'RELEASE', label: '预占释放' },
  { value: 'ACTUAL', label: '实际发生' },
  { value: 'ADJUSTMENT', label: '预算调整' },
  { value: 'REVERSAL', label: '冲销' }
]

export function transactionTypeLabel(value?: string | null): string {
  const normalized = (value ?? '').trim().toUpperCase()
  const matched = TRANSACTION_TYPE_OPTIONS.find(
    (item: { value: BudgetTransactionType; label: string }) => item.value === normalized
  )
  return matched ? matched.label : normalized || '—'
}

export function transactionTypeTagType(value?: string | null): TagType {
  const normalized = (value ?? '').trim().toUpperCase()
  if (normalized === 'RESERVE') return 'warning'
  if (normalized === 'RELEASE') return 'info'
  if (normalized === 'ACTUAL') return 'success'
  if (normalized === 'ADJUSTMENT') return 'info'
  if (normalized === 'REVERSAL') return 'danger'
  return 'info'
}
