import type { TagType } from '@/utils/gad/common/display'

/**
 * GAD-03 属性模板字段类型（`/gad/resource/attribute-field`）。
 */

export type AttributeFieldType =
  | 'TEXT'
  | 'INTEGER'
  | 'DECIMAL'
  | 'DATE'
  | 'DATETIME'
  | 'BOOLEAN'
  | 'ENUM'
  | 'UNIT'

export type AttributeFieldStatus = 'ACTIVE' | 'DISABLED'

export interface AttributeFieldQuery {
  pageNum: number
  pageSize: number
  templateId: string
  companyId?: string
  fieldType?: string
  status?: string
  keyword?: string
}

export interface AttributeFieldVO {
  id: string
  templateId?: string | null
  fieldCode: string
  fieldName: string
  fieldType?: AttributeFieldType | string | null
  unitCode?: string | null
  optionConfig?: string | null
  validationConfig?: string | null
  defaultValue?: string | null
  isRequired?: number | null
  isSearchable?: number | null
  isVisible?: number | null
  sortOrder?: number | null
  status?: AttributeFieldStatus | string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface AttributeFieldUpsertPayload {
  templateId?: string | null
  fieldCode: string
  fieldName: string
  fieldType: string
  unitCode?: string | null
  optionConfig?: string | null
  validationConfig?: string | null
  defaultValue?: string | null
  isRequired?: number
  isSearchable?: number
  isVisible?: number
  sortOrder?: number
}

export interface AttributeFieldStatusPayload {
  targetStatus: AttributeFieldStatus
  changeReason?: string | null
}

export const ATTRIBUTE_FIELD_TYPE_OPTIONS: Array<{ value: AttributeFieldType; label: string }> = [
  { value: 'TEXT', label: '文本' },
  { value: 'INTEGER', label: '整数' },
  { value: 'DECIMAL', label: '小数' },
  { value: 'DATE', label: '日期' },
  { value: 'DATETIME', label: '日期时间' },
  { value: 'BOOLEAN', label: '布尔' },
  { value: 'ENUM', label: '枚举' },
  { value: 'UNIT', label: '单位' }
]

export const ATTRIBUTE_FIELD_STATUS_OPTIONS: Array<{ value: AttributeFieldStatus; label: string }> = [
  { value: 'ACTIVE', label: '启用' },
  { value: 'DISABLED', label: '停用' }
]

export function attributeFieldTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const option = ATTRIBUTE_FIELD_TYPE_OPTIONS.find((item: { value: AttributeFieldType; label: string }) => item.value === value)
  return option ? option.label : value
}

export function attributeFieldStatusLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'ACTIVE') return '启用'
  if (value === 'DISABLED') return '停用'
  return value
}

export function attributeFieldStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'DISABLED') return 'warning'
  return 'info'
}

export function attributeFlagLabel(value?: number | null): string {
  if (value === null || value === undefined) return '—'
  return value === 1 ? '是' : '否'
}
