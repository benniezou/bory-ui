import type { TagType } from '@/utils/gad/common/display'

/**
 * GAD-03 办公资源分类配置类型（`/gad/resource/category`）。
 */

export type ResourceCategoryScope = 'GROUP' | 'COMPANY'
export type ResourceCategoryStatus = 'DRAFT' | 'ACTIVE' | 'DISABLED'
export type ResourceManagementMode = 'INDIVIDUAL' | 'BATCH' | 'SHARED'

export interface ResourceCategoryQuery {
  pageNum: number
  pageSize: number
  companyId?: string
  parentId?: string
  scopeType?: string
  status?: string
  keyword?: string
}

export interface ResourceCategoryVO {
  id: string
  parentId?: string | null
  categoryCode: string
  categoryName: string
  categoryLevel?: number | null
  categoryPath?: string | null
  managementModes?: string | null
  defaultMode?: string | null
  description?: string | null
  scopeType?: ResourceCategoryScope | string | null
  companyId?: string | null
  status?: ResourceCategoryStatus | string | null
  versionNo?: number | null
  sortOrder?: number | null
  createdBy?: string | null
  createdAt?: string | null
  updatedBy?: string | null
  updatedAt?: string | null
}

export interface ResourceCategoryVersionVO {
  id: string
  categoryId?: string | null
  versionNo?: number | null
  parentId?: string | null
  categoryPath?: string | null
  configSnapshot?: string | null
  changeReason?: string | null
  operatorId?: string | null
  operatedAt?: string | null
  effectiveAt?: string | null
  createdAt?: string | null
}

export interface ResourceCategoryLifecycleVO {
  id: string
  categoryId?: string | null
  versionNo?: number | null
  actionType?: string | null
  beforeStatus?: string | null
  afterStatus?: string | null
  impactSnapshot?: string | null
  actionReason?: string | null
  operatorId?: string | null
  reviewerId?: string | null
  reviewedAt?: string | null
  reviewResult?: string | null
  effectiveAt?: string | null
  createdAt?: string | null
}

export interface ResourceCategoryUpsertPayload {
  parentId?: string | null
  categoryCode: string
  categoryName: string
  managementModes: ResourceManagementMode[]
  defaultMode?: string | null
  description?: string | null
  scopeType: ResourceCategoryScope
  companyId?: string | null
  sortOrder?: number
}

export interface ResourceCategoryStatusPayload {
  targetStatus: ResourceCategoryStatus
  changeReason?: string | null
  impactSnapshot?: string | null
}

export interface ResourceCategoryRollbackPayload {
  targetVersionNo: number
  actionReason: string
}

export const RESOURCE_SCOPE_OPTIONS: Array<{ value: ResourceCategoryScope; label: string }> = [
  { value: 'GROUP', label: 'GROUP（集团级）' },
  { value: 'COMPANY', label: 'COMPANY（公司级）' }
]

export const RESOURCE_CATEGORY_STATUS_OPTIONS: Array<{ value: ResourceCategoryStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'ACTIVE', label: '启用' },
  { value: 'DISABLED', label: '停用' }
]

export const RESOURCE_MANAGEMENT_MODE_OPTIONS: Array<{ value: ResourceManagementMode; label: string }> = [
  { value: 'INDIVIDUAL', label: 'INDIVIDUAL（单件）' },
  { value: 'BATCH', label: 'BATCH（批量）' },
  { value: 'SHARED', label: 'SHARED（共享）' }
]

export function resourceScopeLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'GROUP') return '集团级'
  if (value === 'COMPANY') return '公司级'
  return value
}

export function resourceScopeTagType(value?: string | null): TagType {
  return value === 'GROUP' ? 'warning' : value === 'COMPANY' ? 'success' : 'info'
}

export function resourceCategoryStatusLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'DRAFT') return '草稿'
  if (value === 'ACTIVE') return '启用'
  if (value === 'DISABLED') return '停用'
  return value
}

export function resourceCategoryStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'DISABLED') return 'warning'
  return 'info'
}

export function managementModeLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'INDIVIDUAL') return '单件'
  if (value === 'BATCH') return '批量'
  if (value === 'SHARED') return '共享'
  return value
}

export function parseManagementModes(value?: string | null): ResourceManagementMode[] {
  const text = (value ?? '').trim()
  if (text === '') return []
  const allowed: ResourceManagementMode[] = ['INDIVIDUAL', 'BATCH', 'SHARED']
  const raw: string[] = []
  if (text.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(text)
      if (Array.isArray(parsed)) {
        parsed.forEach((item: unknown) => {
          if (typeof item === 'string') raw.push(item)
        })
      }
    } catch {
      return []
    }
  } else {
    text.split(',').forEach((item: string) => raw.push(item.trim()))
  }
  const result: ResourceManagementMode[] = []
  raw.forEach((item: string) => {
    const upper = item.trim().toUpperCase()
    if ((allowed as string[]).includes(upper) && !result.includes(upper as ResourceManagementMode)) {
      result.push(upper as ResourceManagementMode)
    }
  })
  return result
}

export function managementModesText(value?: string | null): string {
  const modes = parseManagementModes(value)
  if (modes.length === 0) return '—'
  return modes.map((mode: ResourceManagementMode) => managementModeLabel(mode)).join('、')
}

export function categoryActionLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'CREATE') return '创建'
  if (value === 'UPDATE') return '修改'
  if (value === 'ACTIVATE') return '启用'
  if (value === 'DISABLE') return '停用'
  if (value === 'REACTIVATE') return '重新启用'
  if (value === 'ROLLBACK') return '回退'
  return value
}
