import type { TagType } from '@/utils/gad/common/display'

/**
 * GAD-03 资源分类模板绑定类型（`/gad/resource/category-template`）。
 */

export type CategoryTemplateBindingScope = 'MANDATORY' | 'DEFAULT' | 'COMPANY'
export type CategoryTemplateStatus = 'ACTIVE' | 'DISABLED'

export interface CategoryTemplateQuery {
  pageNum: number
  pageSize: number
  categoryId?: string
  templateId?: string
  bindingScope?: string
  status?: string
}

export interface CategoryTemplateVO {
  id: string
  categoryId?: string | null
  templateId?: string | null
  bindingScope?: CategoryTemplateBindingScope | string | null
  sortOrder?: number | null
  effectiveFrom?: string | null
  effectiveTo?: string | null
  status?: CategoryTemplateStatus | string | null
  createdAt?: string | null
}

export interface CategoryTemplateUpsertPayload {
  categoryId: string
  templateId: string
  bindingScope?: string | null
  sortOrder?: number
  effectiveFrom?: string | null
  effectiveTo?: string | null
}

export interface CategoryTemplateStatusPayload {
  targetStatus: CategoryTemplateStatus
  changeReason?: string | null
}

export const CATEGORY_TEMPLATE_STATUS_OPTIONS: Array<{ value: CategoryTemplateStatus; label: string }> = [
  { value: 'ACTIVE', label: '启用' },
  { value: 'DISABLED', label: '停用' }
]

export function categoryTemplateStatusLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'ACTIVE') return '启用'
  if (value === 'DISABLED') return '停用'
  return value
}

export function categoryTemplateStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'DISABLED') return 'warning'
  return 'info'
}
