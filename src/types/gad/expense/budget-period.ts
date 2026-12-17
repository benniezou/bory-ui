import type { TagType } from '@/utils/gad/common/display'

export type BudgetPeriodType = 'MONTH' | 'QUARTER' | 'YEAR'
export type BudgetPeriodStatus = 'OPEN' | 'CLOSED'

export interface BudgetPeriodQuery {
  pageNum: number
  pageSize: number
  companyId: string
  keyword?: string
  periodType?: string
  status?: string
}

export interface BudgetPeriodVO {
  id: string
  companyId?: string | null
  periodCode: string
  periodName: string
  periodType: BudgetPeriodType | string
  startDate?: string | null
  endDate?: string | null
  periodStatus: BudgetPeriodStatus | string
  createdBy?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface BudgetPeriodUpsertPayload {
  companyId: string
  periodCode: string
  periodName: string
  periodType: string
  startDate: string
  endDate: string
  reason?: string | null
}

export interface BudgetPeriodStatusPayload {
  id: string
  companyId: string
  status: string
  reason?: string | null
}

export const BUDGET_PERIOD_TYPE_OPTIONS: Array<{ value: BudgetPeriodType; label: string }> = [
  { value: 'MONTH', label: '月度' },
  { value: 'QUARTER', label: '季度' },
  { value: 'YEAR', label: '年度' }
]

export const BUDGET_PERIOD_STATUS_OPTIONS: Array<{ value: BudgetPeriodStatus; label: string }> = [
  { value: 'OPEN', label: '开放' },
  { value: 'CLOSED', label: '已关闭' }
]

export function budgetPeriodTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const hit = BUDGET_PERIOD_TYPE_OPTIONS.find((item) => item.value === value)
  return hit ? hit.label : value
}

export function budgetPeriodTypeTagType(value?: string | null): TagType {
  switch (value) {
    case 'YEAR':
      return 'danger'
    case 'QUARTER':
      return 'warning'
    default:
      return 'info'
  }
}

export function budgetPeriodStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const hit = BUDGET_PERIOD_STATUS_OPTIONS.find((item) => item.value === value)
  return hit ? hit.label : value
}

export function budgetPeriodStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'OPEN':
      return 'success'
    case 'CLOSED':
      return 'info'
    default:
      return 'info'
  }
}

/** 仅开放(OPEN)状态的预算期间允许编辑与关闭。 */
export function canEditBudgetPeriod(status?: string | null): boolean {
  return status === 'OPEN'
}

/** 当前状态可流转到的目标状态（OPEN→CLOSED）。 */
export function budgetPeriodStatusTargets(status?: string | null): BudgetPeriodStatus[] {
  return status === 'OPEN' ? ['CLOSED'] : []
}
