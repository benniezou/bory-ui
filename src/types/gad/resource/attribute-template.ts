import type { TagType } from '@/utils/gad/common/display'

/**
 * GAD-03 资源属性模板类型（`/gad/resource/attribute-template`）。
 */

export type AttributeTemplateScope = 'GROUP' | 'COMPANY'
export type AttributeTemplateStatus = 'DRAFT' | 'ACTIVE' | 'DISABLED'

export interface AttributeTemplateQuery {
  pageNum: number
  pageSize: number
  companyId?: string
  scopeType?: string
  status?: string
  keyword?: string
}

export interface AttributeTemplateVO {
  id: string
  templateCode: string
  templateName: string
  scopeType?: AttributeTemplateScope | string | null
  companyId?: string | null
  description?: string | null
  status?: AttributeTemplateStatus | string | null
  versionNo?: number | null
  createdBy?: string | null
  createdAt?: string | null
  updatedBy?: string | null
  updatedAt?: string | null
}

export interface AttributeTemplateUpsertPayload {
  templateCode: string
  templateName: string
  scopeType: AttributeTemplateScope
  companyId?: string | null
  description?: string | null
}

export interface AttributeTemplateStatusPayload {
  targetStatus: AttributeTemplateStatus
  changeReason?: string | null
}

export const ATTRIBUTE_TEMPLATE_SCOPE_OPTIONS: Array<{ value: AttributeTemplateScope; label: string }> = [
  { value: 'GROUP', label: 'GROUP（集团级）' },
  { value: 'COMPANY', label: 'COMPANY（公司级）' }
]

export const ATTRIBUTE_TEMPLATE_STATUS_OPTIONS: Array<{ value: AttributeTemplateStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'ACTIVE', label: '启用' },
  { value: 'DISABLED', label: '停用' }
]

export function attributeTemplateScopeLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'GROUP') return '集团级'
  if (value === 'COMPANY') return '公司级'
  return value
}

export function attributeTemplateScopeTagType(value?: string | null): TagType {
  return value === 'GROUP' ? 'warning' : value === 'COMPANY' ? 'success' : 'info'
}

export function attributeTemplateStatusLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'DRAFT') return '草稿'
  if (value === 'ACTIVE') return '启用'
  if (value === 'DISABLED') return '停用'
  return value
}

export function attributeTemplateStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'DISABLED') return 'warning'
  return 'info'
}
