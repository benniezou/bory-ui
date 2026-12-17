import type { TagType } from '@/utils/gad/common/display'

export type MenuLineStatus = 'PLANNED' | 'AVAILABLE' | 'SOLD_OUT' | 'CANCELLED'

export const MENU_LINE_STATUS_OPTIONS: Array<{ value: MenuLineStatus; label: string }> = [
  { value: 'PLANNED', label: '计划中' },
  { value: 'AVAILABLE', label: '可供应' },
  { value: 'SOLD_OUT', label: '已售罄' },
  { value: 'CANCELLED', label: '已取消' }
]

export function menuLineStatusLabel(value?: string | null): string {
  return MENU_LINE_STATUS_OPTIONS.find((item: { value: MenuLineStatus; label: string }) => item.value === value)?.label ?? (value ?? '-')
}

export function menuLineStatusTagType(value?: string | null): TagType {
  if (value === 'AVAILABLE') return 'success'
  if (value === 'SOLD_OUT') return 'warning'
  if (value === 'CANCELLED') return 'danger'
  return 'info'
}

export interface MenuLineQuery {
  companyId: string
  menuId: string
  pageNum: number
  pageSize: number
  canteenId?: string
  mealPeriodId?: string
  dishId?: string
  serviceDate?: string
  lineStatus?: string
}

export interface MenuLineVO {
  id: string
  menuId: string
  canteenId: string
  mealPeriodId: string
  dishId: string
  serviceDate: string | null
  plannedQuantity: string | null
  salePrice: string | null
  currencyCode: string | null
  availableQuantity: string | null
  soldQuantity: string | null
  lineStatus: string
  sortOrder: number | null
  remark: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface MenuLineUpsertPayload {
  companyId: string
  menuId: string
  mealPeriodId: string
  dishId: string
  serviceDate: string
  plannedQuantity?: number | null
  salePrice?: number | null
  currencyCode?: string | null
  availableQuantity?: number | null
  lineStatus?: string | null
  sortOrder?: number | null
  remark?: string | null
  changeReason?: string | null
}
