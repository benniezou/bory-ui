import type { TagType } from '@/utils/gad/common/display'

export type BudgetStatus = 'DRAFT' | 'ACTIVE' | 'FROZEN' | 'CLOSED'
export type BudgetControlMode = 'NONE' | 'WARNING' | 'BLOCK'

export interface ExpenseBudgetQuery {
  companyId?: string | number | null
  keyword?: string
  budgetPeriodId?: string | number | null
  expenseCategoryId?: string | number | null
  departmentId?: string | number | null
  budgetStatus?: string
  controlMode?: string
  currencyCode?: string
  pageNum: number
  pageSize: number
}

export interface ExpenseBudgetVO {
  id: string
  companyId: string | null
  budgetNo: string | null
  budgetName: string | null
  budgetPeriodId: string | null
  expenseCategoryId: string | null
  departmentId: string | null
  costCenterCode: string | null
  currencyCode: string | null
  budgetAmount: string | null
  adjustedAmount: string | null
  consumedAmount: string | null
  actualAmount: string | null
  availableAmount: string | null
  controlMode: string | null
  budgetStatus: string | null
  createdBy: string | null
  createdAt: string | null
  updatedBy: string | null
  updatedAt: string | null
}

export interface ExpenseBudgetUpsertPayload {
  companyId?: string | number | null
  budgetName: string
  budgetPeriodId?: string | number | null
  expenseCategoryId?: string | number | null
  departmentId?: string | number | null
  costCenterCode?: string | null
  currencyCode: string
  budgetAmount: string
  controlMode?: string | null
  reason?: string | null
}

export interface ExpenseBudgetStatusPayload {
  companyId?: string | number | null
  status: BudgetStatus
  reason?: string | null
}

export interface ExpenseBudgetActionPayload {
  companyId?: string | number | null
  reason?: string | null
}

export const BUDGET_STATUS_OPTIONS: Array<{ value: BudgetStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'ACTIVE', label: '生效' },
  { value: 'FROZEN', label: '冻结' },
  { value: 'CLOSED', label: '关闭' }
]

export const BUDGET_CONTROL_MODE_OPTIONS: Array<{ value: BudgetControlMode; label: string }> = [
  { value: 'NONE', label: '不控制' },
  { value: 'WARNING', label: '超支预警' },
  { value: 'BLOCK', label: '超支阻断' }
]

export const BUDGET_STATUS_TRANSITIONS: Record<BudgetStatus, BudgetStatus[]> = {
  DRAFT: ['ACTIVE', 'CLOSED'],
  ACTIVE: ['FROZEN', 'CLOSED'],
  FROZEN: ['ACTIVE', 'CLOSED'],
  CLOSED: []
}

export function budgetStatusLabel(value?: string | null): string {
  const normalized = (value ?? '').trim().toUpperCase()
  const matched = BUDGET_STATUS_OPTIONS.find(
    (item: { value: BudgetStatus; label: string }) => item.value === normalized
  )
  return matched ? matched.label : normalized || '—'
}

export function budgetStatusTagType(value?: string | null): TagType {
  const normalized = (value ?? '').trim().toUpperCase()
  if (normalized === 'ACTIVE') return 'success'
  if (normalized === 'FROZEN') return 'warning'
  if (normalized === 'CLOSED') return 'info'
  return 'info'
}

export function controlModeLabel(value?: string | null): string {
  const normalized = (value ?? '').trim().toUpperCase()
  const matched = BUDGET_CONTROL_MODE_OPTIONS.find(
    (item: { value: BudgetControlMode; label: string }) => item.value === normalized
  )
  return matched ? matched.label : normalized || '—'
}

export function controlModeTagType(value?: string | null): TagType {
  const normalized = (value ?? '').trim().toUpperCase()
  if (normalized === 'BLOCK') return 'danger'
  if (normalized === 'WARNING') return 'warning'
  return 'info'
}

export function budgetNextStatuses(current?: string | null): BudgetStatus[] {
  const normalized = (current ?? '').trim().toUpperCase() as BudgetStatus
  return BUDGET_STATUS_TRANSITIONS[normalized] ?? []
}

export function budgetTransitionLabel(status: BudgetStatus): string {
  return budgetStatusLabel(status)
}
