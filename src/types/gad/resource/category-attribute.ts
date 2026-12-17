import type { TagType } from '@/utils/gad/common/display'

/**
 * GAD-03 资源分类属性类型（`/gad/resource/category-attribute`）。
 */

export type CategoryAttributeFieldType =
  | 'TEXT'
  | 'INTEGER'
  | 'DECIMAL'
  | 'DATE'
  | 'DATETIME'
  | 'BOOLEAN'
  | 'ENUM'
  | 'UNIT'

export type CategoryAttributePriorityLevel =
  | 'GROUP_MANDATORY'
  | 'GROUP_DEFAULT'
  | 'COMPANY_OVERRIDE'
  | 'CATEGORY_EXTRA'
  | 'CATEGORY'

export type CategoryAttributeStatus = 'ACTIVE' | 'DISABLED'

export interface CategoryAttributeQuery {
  pageNum: number
  pageSize: number
  categoryId?: string
  fieldType?: string
  status?: string
  keyword?: string
}

export interface CategoryAttributeVO {
  id: string
  categoryId?: string | null
  fieldCode: string
  fieldName: string
  fieldType?: CategoryAttributeFieldType | string | null
  isRequired?: number | null
  isVisible?: number | null
  validationConfig?: string | null
  defaultValue?: string | null
  priorityLevel?: CategoryAttributePriorityLevel | string | null
  versionNo?: number | null
  status?: CategoryAttributeStatus | string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface CategoryAttributeUpsertPayload {
  categoryId?: string | null
  fieldCode: string
  fieldName: string
  fieldType: string
  isRequired?: number
  isVisible?: number
  validationConfig?: string | null
  defaultValue?: string | null
  priorityLevel?: string | null
}

export interface CategoryAttributeStatusPayload {
  targetStatus: CategoryAttributeStatus
  changeReason?: string | null
}

export const CATEGORY_ATTRIBUTE_FIELD_TYPE_OPTIONS: Array<{ value: CategoryAttributeFieldType; label: string }> = [
  { value: 'TEXT', label: '文本' },
  { value: 'INTEGER', label: '整数' },
  { value: 'DECIMAL', label: '小数' },
  { value: 'DATE', label: '日期' },
  { value: 'DATETIME', label: '日期时间' },
  { value: 'BOOLEAN', label: '布尔' },
  { value: 'ENUM', label: '枚举' },
  { value: 'UNIT', label: '单位' }
]

export const CATEGORY_ATTRIBUTE_PRIORITY_OPTIONS: Array<{ value: CategoryAttributePriorityLevel; label: string }> = [
  { value: 'GROUP_MANDATORY', label: 'GROUP_MANDATORY（集团强制）' },
  { value: 'GROUP_DEFAULT', label: 'GROUP_DEFAULT（集团默认）' },
  { value: 'COMPANY_OVERRIDE', label: 'COMPANY_OVERRIDE（公司覆盖）' },
  { value: 'CATEGORY_EXTRA', label: 'CATEGORY_EXTRA（分类扩展）' },
  { value: 'CATEGORY', label: 'CATEGORY（分类默认）' }
]

export const CATEGORY_ATTRIBUTE_STATUS_OPTIONS: Array<{ value: CategoryAttributeStatus; label: string }> = [
  { value: 'ACTIVE', label: '启用' },
  { value: 'DISABLED', label: '停用' }
]

export function categoryAttributeFieldTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const option = CATEGORY_ATTRIBUTE_FIELD_TYPE_OPTIONS.find(
    (item: { value: CategoryAttributeFieldType; label: string }) => item.value === value
  )
  return option ? option.label : value
}

export function categoryAttributePriorityLabel(value?: string | null): string {
  if (!value) return '—'
  const option = CATEGORY_ATTRIBUTE_PRIORITY_OPTIONS.find(
    (item: { value: CategoryAttributePriorityLevel; label: string }) => item.value === value
  )
  return option ? option.label : value
}

export function categoryAttributePriorityTagType(value?: string | null): TagType {
  if (value === 'GROUP_MANDATORY') return 'danger'
  if (value === 'GROUP_DEFAULT') return 'warning'
  if (value === 'COMPANY_OVERRIDE') return 'success'
  if (value === 'CATEGORY_EXTRA') return 'info'
  return 'info'
}

export function categoryAttributeStatusLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'ACTIVE') return '启用'
  if (value === 'DISABLED') return '停用'
  return value
}

export function categoryAttributeStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'DISABLED') return 'warning'
  return 'info'
}

export function categoryAttributeFlagLabel(value?: number | null): string {
  if (value === null || value === undefined) return '—'
  return value === 1 ? '是' : '否'
}
