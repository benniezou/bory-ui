import type { TagType } from '@/utils/gad/common/display'

export type DishCategoryStatus = 'ACTIVE' | 'INACTIVE'

export const DISH_CATEGORY_STATUS_OPTIONS: Array<{ value: DishCategoryStatus; label: string }> = [
  { value: 'ACTIVE', label: '启用' },
  { value: 'INACTIVE', label: '停用' }
]

export function dishCategoryStatusLabel(value?: string | null): string {
  return DISH_CATEGORY_STATUS_OPTIONS.find((item: { value: DishCategoryStatus; label: string }) => item.value === value)?.label ?? (value ?? '-')
}

export function dishCategoryStatusTagType(value?: string | null): TagType {
  return value === 'ACTIVE' ? 'success' : 'info'
}

export interface DishCategoryQuery {
  companyId: string
  pageNum: number
  pageSize: number
  parentId?: string
  status?: string
  keyword?: string
}

export interface DishCategoryVO {
  id: string
  companyId: string
  categoryCode: string
  categoryName: string
  parentId: string | null
  categoryPath: string | null
  sortOrder: number | null
  status: string
  remark: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface DishCategoryUpsertPayload {
  companyId: string
  categoryCode: string
  categoryName: string
  parentId?: string | null
  sortOrder?: number | null
  status?: string | null
  remark?: string | null
  changeReason?: string | null
}
