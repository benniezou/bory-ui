import type { TagType } from '@/utils/gad/common/display'

export type ExpensePolicyStatus = 'DRAFT' | 'ACTIVE' | 'INACTIVE'

export interface ExpensePolicyQuery {
  pageNum: number
  pageSize: number
  companyId: string
  keyword?: string
  categoryId?: string
  sourceDomain?: string
  status?: string
  policyVersion?: number | null
}

export interface ExpensePolicyVO {
  id: string
  companyId?: string | null
  policyCode: string
  policyName: string
  categoryId?: string | null
  sourceDomain?: string | null
  maxAmount?: string | null
  currencyCode?: string | null
  requiresInvoice?: number | null
  requiresReview?: number | null
  allowOverBudget?: number | null
  effectiveFrom?: string | null
  effectiveTo?: string | null
  policyVersion?: number | null
  policyStatus: ExpensePolicyStatus | string
  policyDescription?: string | null
  createdBy?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface ExpensePolicyUpsertPayload {
  companyId: string
  policyCode: string
  policyName: string
  categoryId?: string | null
  sourceDomain?: string | null
  maxAmount?: number | null
  currencyCode?: string | null
  requiresInvoice?: number | null
  requiresReview?: number | null
  allowOverBudget?: number | null
  effectiveFrom: string
  effectiveTo?: string | null
  policyVersion?: number | null
  policyDescription?: string | null
  reason?: string | null
}

export interface ExpensePolicyStatusPayload {
  id: string
  companyId: string
  status: string
  reason?: string | null
}

export interface ExpensePolicyVersionPayload {
  id: string
  companyId: string
  reason?: string | null
}

export const EXPENSE_POLICY_STATUS_OPTIONS: Array<{ value: ExpensePolicyStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'ACTIVE', label: '已生效' },
  { value: 'INACTIVE', label: '已停用' }
]

export function expensePolicyStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const hit = EXPENSE_POLICY_STATUS_OPTIONS.find((item) => item.value === value)
  return hit ? hit.label : value
}

export function expensePolicyStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'ACTIVE':
      return 'success'
    case 'DRAFT':
      return 'warning'
    default:
      return 'info'
  }
}

/** 仅草稿(DRAFT)状态的政策允许修改。 */
export function canEditExpensePolicy(status?: string | null): boolean {
  return status === 'DRAFT'
}

/** 已生效(ACTIVE)或已停用(INACTIVE)状态的政策允许升级新版本。 */
export function canNewExpensePolicyVersion(status?: string | null): boolean {
  return status === 'ACTIVE' || status === 'INACTIVE'
}

/** 当前状态可流转到的目标状态（DRAFT→ACTIVE；ACTIVE→INACTIVE；INACTIVE→ACTIVE）。 */
export function expensePolicyStatusTargets(status?: string | null): ExpensePolicyStatus[] {
  switch (status) {
    case 'DRAFT':
      return ['ACTIVE']
    case 'ACTIVE':
      return ['INACTIVE']
    case 'INACTIVE':
      return ['ACTIVE']
    default:
      return []
  }
}
