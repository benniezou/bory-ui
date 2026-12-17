import type { TagType } from '@/utils/gad/common/display'

export type ExpenseFileCategory = 'INVOICE' | 'RECEIPT' | 'CONTRACT' | 'PROOF' | 'OTHER'
export type ExpenseFileRelationStatus = 'ACTIVE' | 'INACTIVE'

export interface ExpenseFileQuery {
  companyId?: string | number | null
  expenseId?: string | number | null
  fileCategory?: string
  relationStatus?: string
  pageNum: number
  pageSize: number
}

export interface ExpenseFileVO {
  id: string
  companyId: string | null
  expenseId: string | null
  fileRelationId: string | null
  fileCategory: string | null
  relationStatus: string | null
  createdBy: string | null
  createdAt: string | null
}

export interface ExpenseFileBindPayload {
  companyId?: string | number | null
  expenseId?: string | number | null
  fileRelationId?: string | number | null
  fileCategory: ExpenseFileCategory
  reason?: string | null
}

export interface ExpenseFileUnbindPayload {
  companyId?: string | number | null
  reason?: string | null
}

export const EXPENSE_FILE_CATEGORY_OPTIONS: Array<{ value: ExpenseFileCategory; label: string }> = [
  { value: 'INVOICE', label: '发票' },
  { value: 'RECEIPT', label: '收据' },
  { value: 'CONTRACT', label: '合同' },
  { value: 'PROOF', label: '证明材料' },
  { value: 'OTHER', label: '其他' }
]

export const EXPENSE_FILE_STATUS_OPTIONS: Array<{
  value: ExpenseFileRelationStatus
  label: string
}> = [
  { value: 'ACTIVE', label: '生效' },
  { value: 'INACTIVE', label: '已解绑' }
]

export function expenseFileCategoryLabel(value?: string | null): string {
  const normalized = (value ?? '').trim().toUpperCase()
  const matched = EXPENSE_FILE_CATEGORY_OPTIONS.find(
    (item: { value: ExpenseFileCategory; label: string }) => item.value === normalized
  )
  return matched ? matched.label : normalized || '—'
}

export function expenseFileStatusLabel(value?: string | null): string {
  const normalized = (value ?? '').trim().toUpperCase()
  const matched = EXPENSE_FILE_STATUS_OPTIONS.find(
    (item: { value: ExpenseFileRelationStatus; label: string }) => item.value === normalized
  )
  return matched ? matched.label : normalized || '—'
}

export function expenseFileStatusTagType(value?: string | null): TagType {
  return (value ?? '').trim().toUpperCase() === 'ACTIVE' ? 'success' : 'info'
}

export function isExpenseFileActive(status?: string | null): boolean {
  return (status ?? '').trim().toUpperCase() === 'ACTIVE'
}
