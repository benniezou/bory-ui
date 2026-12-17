import type { TagType } from '@/utils/gad/common/display'

export type BudgetAdjustmentType = 'INCREASE' | 'DECREASE' | 'TRANSFER'
export type BudgetAdjustmentStatus = 'DRAFT' | 'CONFIRMED' | 'CANCELLED'

export interface ExpenseBudgetAdjustmentQuery {
  companyId?: string | number | null
  keyword?: string
  budgetId?: string | number | null
  adjustmentType?: string
  adjustmentStatus?: string
  sourceBudgetId?: string | number | null
  targetBudgetId?: string | number | null
  pageNum: number
  pageSize: number
}

export interface ExpenseBudgetAdjustmentVO {
  id: string
  companyId: string | null
  adjustmentNo: string | null
  budgetId: string | null
  adjustmentType: string | null
  adjustmentAmount: string | null
  currencyCode: string | null
  sourceBudgetId: string | null
  targetBudgetId: string | null
  adjustmentReason: string | null
  adjustmentStatus: string | null
  reviewedBy: string | null
  reviewedAt: string | null
  createdBy: string | null
  createdAt: string | null
}

export interface ExpenseBudgetAdjustmentUpsertPayload {
  companyId?: string | number | null
  budgetId?: string | number | null
  adjustmentType: BudgetAdjustmentType
  adjustmentAmount: string
  currencyCode: string
  sourceBudgetId?: string | number | null
  targetBudgetId?: string | number | null
  adjustmentReason: string
  reason?: string | null
}

export interface ExpenseBudgetAdjustmentActionPayload {
  companyId?: string | number | null
  reason?: string | null
}

export const ADJUSTMENT_TYPE_OPTIONS: Array<{ value: BudgetAdjustmentType; label: string }> = [
  { value: 'INCREASE', label: '追加预算' },
  { value: 'DECREASE', label: '追减预算' },
  { value: 'TRANSFER', label: '预算调剂' }
]

export const ADJUSTMENT_STATUS_OPTIONS: Array<{ value: BudgetAdjustmentStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'CANCELLED', label: '已取消' }
]

export function adjustmentTypeLabel(value?: string | null): string {
  const normalized = (value ?? '').trim().toUpperCase()
  const matched = ADJUSTMENT_TYPE_OPTIONS.find(
    (item: { value: BudgetAdjustmentType; label: string }) => item.value === normalized
  )
  return matched ? matched.label : normalized || '—'
}

export function adjustmentStatusLabel(value?: string | null): string {
  const normalized = (value ?? '').trim().toUpperCase()
  const matched = ADJUSTMENT_STATUS_OPTIONS.find(
    (item: { value: BudgetAdjustmentStatus; label: string }) => item.value === normalized
  )
  return matched ? matched.label : normalized || '—'
}

export function adjustmentStatusTagType(value?: string | null): TagType {
  const normalized = (value ?? '').trim().toUpperCase()
  if (normalized === 'CONFIRMED') return 'success'
  if (normalized === 'CANCELLED') return 'info'
  return 'warning'
}

export function adjustmentTypeTagType(value?: string | null): TagType {
  const normalized = (value ?? '').trim().toUpperCase()
  if (normalized === 'INCREASE') return 'success'
  if (normalized === 'DECREASE') return 'danger'
  if (normalized === 'TRANSFER') return 'warning'
  return 'info'
}
