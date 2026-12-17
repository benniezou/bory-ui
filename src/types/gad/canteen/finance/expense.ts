/**
 * GAD-07 员工餐厅：餐厅日常费用类型契约（菜单 gad/canteen/finance/expense）。
 */

export type CanteenExpenseType = 'UTILITY' | 'CLEANING' | 'EQUIPMENT' | 'SERVICE' | 'OTHER'

export type CanteenExpenseStatus = 'DRAFT' | 'CONFIRMED' | 'CANCELLED'

export type CanteenExpenseCollectStatus = 'PENDING' | 'SYNCED' | 'FAILED' | 'REVERSED'

export interface CanteenSelectOption<T extends string = string> {
  value: T
  label: string
}

export interface CanteenExpenseQuery {
  pageNum: number
  pageSize: number
  companyId?: string | number
  canteenId?: string | number
  expenseType?: string
  status?: string
  gad10CollectStatus?: string
  expenseDateFrom?: string
  expenseDateTo?: string
  keyword?: string
}

export interface CanteenExpenseVO {
  id: string
  companyId: string
  expenseNo: string
  canteenId: string
  expenseType: string
  expenseDate: string
  expenseDescription: string
  supplierId: string | null
  quantity: string | null
  unitPrice: string | null
  expenseAmount: string
  currencyCode: string
  status: string
  confirmedBy: string | null
  confirmedAt: string | null
  gad10CollectStatus: string
  gad10ExpenseId: string | null
  gad10SyncedAt: string | null
  remark: string | null
  createdBy: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface CanteenExpenseUpsertPayload {
  companyId: string | number
  canteenId: string
  expenseType: string
  expenseDate: string
  expenseDescription: string
  supplierId?: string | null
  quantity?: number | null
  unitPrice?: number | null
  expenseAmount: number
  currencyCode: string
  remark?: string | null
  reason?: string | null
  changeReason?: string | null
}

export interface CanteenExpenseConfirmPayload {
  companyId: string | number
  reason?: string | null
  changeReason?: string | null
}

export interface CanteenExpenseCancelPayload {
  companyId: string | number
  reason: string
  changeReason?: string | null
}

export const CANTEEN_EXPENSE_TYPE_OPTIONS: CanteenSelectOption<CanteenExpenseType>[] = [
  { value: 'UTILITY', label: '水电费' },
  { value: 'CLEANING', label: '清洁费' },
  { value: 'EQUIPMENT', label: '设备费' },
  { value: 'SERVICE', label: '服务费' },
  { value: 'OTHER', label: '其他' }
]

export const CANTEEN_EXPENSE_STATUS_OPTIONS: CanteenSelectOption<CanteenExpenseStatus>[] = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'CANCELLED', label: '已作废' }
]

export const CANTEEN_EXPENSE_COLLECT_STATUS_OPTIONS: CanteenSelectOption<CanteenExpenseCollectStatus>[] = [
  { value: 'PENDING', label: '待归集' },
  { value: 'SYNCED', label: '已归集' },
  { value: 'FAILED', label: '归集失败' },
  { value: 'REVERSED', label: '已冲销' }
]

const EXPENSE_TYPE_LABEL_MAP: Record<string, string> = {
  UTILITY: '水电费',
  CLEANING: '清洁费',
  EQUIPMENT: '设备费',
  SERVICE: '服务费',
  OTHER: '其他'
}

const EXPENSE_STATUS_LABEL_MAP: Record<string, string> = {
  DRAFT: '草稿',
  CONFIRMED: '已确认',
  CANCELLED: '已作废'
}

const COLLECT_STATUS_LABEL_MAP: Record<string, string> = {
  PENDING: '待归集',
  SYNCED: '已归集',
  FAILED: '归集失败',
  REVERSED: '已冲销'
}

export function expenseTypeLabel(value: string | null | undefined): string {
  if (!value) return '—'
  return EXPENSE_TYPE_LABEL_MAP[value] ?? value
}

export function expenseStatusLabel(status: string | null | undefined): string {
  if (!status) return '—'
  return EXPENSE_STATUS_LABEL_MAP[status] ?? status
}

export function expenseStatusTagType(
  status: string | null | undefined
): 'success' | 'warning' | 'danger' | 'info' | 'primary' {
  if (status === 'CONFIRMED') return 'success'
  if (status === 'DRAFT') return 'warning'
  if (status === 'CANCELLED') return 'info'
  return 'info'
}

export function expenseCollectStatusLabel(status: string | null | undefined): string {
  if (!status) return '—'
  return COLLECT_STATUS_LABEL_MAP[status] ?? status
}

export function expenseCollectStatusTagType(
  status: string | null | undefined
): 'success' | 'warning' | 'danger' | 'info' | 'primary' {
  if (status === 'SYNCED') return 'success'
  if (status === 'FAILED') return 'danger'
  if (status === 'REVERSED') return 'warning'
  if (status === 'PENDING') return 'info'
  return 'info'
}
