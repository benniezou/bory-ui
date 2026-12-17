import type { TagType } from '@/utils/gad/common/display'

/** GAD-09 行政事务 - 行政服务分类类型契约（对应 `/gad/affair/service-category`）。 */

export type ServiceCategoryStatus = 'ACTIVE' | 'INACTIVE'

export interface ServiceCategoryQuery {
  companyId: string
  pageNum: number
  pageSize: number
  status?: string
  parentId?: string
  keyword?: string
}

export interface ServiceCategoryVO {
  id: string
  companyId: string
  categoryCode: string
  categoryName: string
  parentId?: string | null
  categoryPath?: string | null
  description?: string | null
  sortOrder?: number | null
  status?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface ServiceCategoryUpsertPayload {
  companyId: string
  categoryCode: string
  categoryName: string
  parentId?: string | null
  description?: string | null
  sortOrder?: number | null
  status?: string | null
}

export interface ServiceCatalogActionPayload {
  reason?: string | null
  comment?: string | null
}

export const SERVICE_CATEGORY_STATUS_OPTIONS: Array<{ value: ServiceCategoryStatus; label: string }> = [
  { value: 'ACTIVE', label: '启用' },
  { value: 'INACTIVE', label: '停用' }
]

export function serviceCategoryStatusLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'ACTIVE') return '启用'
  if (value === 'INACTIVE') return '停用'
  return value
}

export function serviceCategoryStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'INACTIVE') return 'info'
  return 'warning'
}
