import type { TagType } from '@/utils/gad/common/display'

export type DishStatus = 'ACTIVE' | 'INACTIVE'
export type DishType = 'NORMAL' | 'VEGETARIAN' | 'HALAL' | 'DIET' | 'OTHER'

export const DISH_STATUS_OPTIONS: Array<{ value: DishStatus; label: string }> = [
  { value: 'ACTIVE', label: '启用' },
  { value: 'INACTIVE', label: '停用' }
]

export const DISH_TYPE_OPTIONS: Array<{ value: DishType; label: string }> = [
  { value: 'NORMAL', label: '普通' },
  { value: 'VEGETARIAN', label: '素食' },
  { value: 'HALAL', label: '清真' },
  { value: 'DIET', label: '减脂餐' },
  { value: 'OTHER', label: '其他' }
]

export function dishStatusLabel(value?: string | null): string {
  return DISH_STATUS_OPTIONS.find((item: { value: DishStatus; label: string }) => item.value === value)?.label ?? (value ?? '-')
}

export function dishStatusTagType(value?: string | null): TagType {
  return value === 'ACTIVE' ? 'success' : 'info'
}

export function dishTypeLabel(value?: string | null): string {
  return DISH_TYPE_OPTIONS.find((item: { value: DishType; label: string }) => item.value === value)?.label ?? (value ?? '-')
}

export interface DishQuery {
  companyId: string
  pageNum: number
  pageSize: number
  categoryId?: string
  dishType?: string
  status?: string
  keyword?: string
}

export interface DishVO {
  id: string
  companyId: string
  dishCode: string
  dishName: string
  categoryId: string | null
  dishType: string | null
  specification: string | null
  unitCode: string | null
  standardPrice: string | null
  costReference: string | null
  currencyCode: string | null
  allergenInfo: string | null
  nutritionInfo: string | null
  imageFileRelationId: string | null
  status: string
  remark: string | null
  createdBy?: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface DishUpsertPayload {
  companyId: string
  dishCode: string
  dishName: string
  categoryId?: string | null
  dishType?: string | null
  specification?: string | null
  unitCode?: string | null
  standardPrice?: number | null
  costReference?: number | null
  currencyCode?: string | null
  allergenInfo?: string | null
  nutritionInfo?: string | null
  imageFileRelationId?: string | null
  status?: string | null
  remark?: string | null
  changeReason?: string | null
}
