/**
 * GAD-07 员工餐厅：就餐消费冲销类型契约（菜单 gad/canteen/meal/meal-reversal）。
 */

export type CanteenMealReversalStatus = 'DRAFT' | 'CONFIRMED' | 'CANCELLED'

export interface CanteenMealReversalQuery {
  pageNum: number
  pageSize: number
  companyId?: string | number
  mealRecordId?: string | number
  reversalStatus?: string
  keyword?: string
}

export interface CanteenMealReversalVO {
  id: string
  companyId: string
  reversalNo: string
  mealRecordId: string
  reversalAmount: string
  currencyCode: string
  reversalReason: string
  reversalStatus: string
  confirmedBy: string
  confirmedAt: string
  createdBy: string
  createdAt: string
}

export interface CanteenMealReversalCreatePayload {
  companyId: string | number
  mealRecordId: string
  reversalAmount: number
  currencyCode?: string | null
  reversalReason: string
  reversalStatus?: 'CONFIRMED'
  confirmedBy: string
  changeReason?: string | null
}

export interface CanteenSelectOption<T extends string = string> {
  value: T
  label: string
}

export const CANTEEN_MEAL_REVERSAL_STATUS_OPTIONS: CanteenSelectOption<CanteenMealReversalStatus>[] = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'CANCELLED', label: '已取消' }
]

const STATUS_LABEL_MAP: Record<string, string> = {
  DRAFT: '草稿',
  CONFIRMED: '已确认',
  CANCELLED: '已取消'
}

export function mealReversalStatusLabel(status: string | null | undefined): string {
  if (!status) return '—'
  return STATUS_LABEL_MAP[status] ?? status
}

export function mealReversalStatusTagType(
  status: string | null | undefined
): 'success' | 'warning' | 'danger' | 'info' | 'primary' {
  if (status === 'CONFIRMED') return 'success'
  if (status === 'DRAFT') return 'warning'
  if (status === 'CANCELLED') return 'info'
  return 'info'
}
