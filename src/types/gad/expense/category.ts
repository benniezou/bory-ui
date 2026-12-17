import type { TagType } from '@/utils/gad/common/display'

export type ExpenseNature = 'OPERATING' | 'CAPITAL' | 'OTHER'
export type ExpenseCategoryStatus = 'ACTIVE' | 'INACTIVE'

export interface ExpenseCategoryQuery {
  pageNum: number
  pageSize: number
  companyId: string
  keyword?: string
  parentId?: string
  expenseNature?: string
  status?: string
}

export interface ExpenseCategoryVO {
  id: string
  companyId?: string | null
  categoryCode: string
  categoryName: string
  parentId?: string | null
  categoryPath?: string | null
  expenseNature?: ExpenseNature | string | null
  defaultTaxRate?: string | null
  requiresInvoice?: number | null
  requiresBudget?: number | null
  status: ExpenseCategoryStatus | string
  sortOrder?: number | null
  remark?: string | null
  createdBy?: string | null
  createdAt?: string | null
  updatedBy?: string | null
  updatedAt?: string | null
}

export interface ExpenseCategoryUpsertPayload {
  companyId: string
  categoryCode: string
  categoryName: string
  parentId?: string | null
  expenseNature?: string | null
  defaultTaxRate?: number | null
  requiresInvoice?: number | null
  requiresBudget?: number | null
  sortOrder?: number | null
  remark?: string | null
  reason?: string | null
}

export interface ExpenseCategoryStatusPayload {
  id: string
  companyId: string
  status: string
  reason?: string | null
}

export const EXPENSE_NATURE_OPTIONS: Array<{ value: ExpenseNature; label: string }> = [
  { value: 'OPERATING', label: '经营性费用' },
  { value: 'CAPITAL', label: '资本性支出' },
  { value: 'OTHER', label: '其他' }
]

export const EXPENSE_CATEGORY_STATUS_OPTIONS: Array<{
  value: ExpenseCategoryStatus
  label: string
}> = [
  { value: 'ACTIVE', label: '启用' },
  { value: 'INACTIVE', label: '停用' }
]

export const YES_NO_FLAG_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: '否' },
  { value: 1, label: '是' }
]

export function expenseNatureLabel(value?: string | null): string {
  if (!value) return '—'
  const hit = EXPENSE_NATURE_OPTIONS.find((item) => item.value === value)
  return hit ? hit.label : value
}

export function expenseNatureTagType(value?: string | null): TagType {
  switch (value) {
    case 'OPERATING':
      return 'success'
    case 'CAPITAL':
      return 'warning'
    default:
      return 'info'
  }
}

export function expenseCategoryStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const hit = EXPENSE_CATEGORY_STATUS_OPTIONS.find((item) => item.value === value)
  return hit ? hit.label : value
}

export function expenseCategoryStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'ACTIVE':
      return 'success'
    case 'INACTIVE':
      return 'info'
    default:
      return 'info'
  }
}

export function yesNoFlagLabel(value?: number | string | null): string {
  if (value === null || value === undefined || value === '') return '—'
  const num = Number(value)
  if (num === 1) return '是'
  if (num === 0) return '否'
  return String(value)
}

export function yesNoFlagTagType(value?: number | string | null): TagType {
  return Number(value) === 1 ? 'success' : 'info'
}

/** 当前状态可切换到的目标状态（ACTIVE↔INACTIVE）。 */
export function expenseCategoryStatusTargets(status?: string | null): ExpenseCategoryStatus[] {
  if (status === 'ACTIVE') return ['INACTIVE']
  if (status === 'INACTIVE') return ['ACTIVE']
  return []
}
