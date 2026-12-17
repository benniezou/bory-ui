import type { TagType } from '@/utils/gad/common/display'

/**
 * GAD-11 报表分类（gad_report_category）类型契约。
 *
 * 归属范围 GROUP=集团公共（companyId 为空），COMPANY=公司专属；
 * 状态仅二进制 ACTIVE ⇄ INACTIVE；编码与归属范围创建后不可修改。
 */
export type ReportCategoryScopeType = 'GROUP' | 'COMPANY'
export type ReportCategoryStatus = 'ACTIVE' | 'INACTIVE'

export interface ReportCategoryQuery {
  companyId: string
  scopeType?: ReportCategoryScopeType | ''
  status?: ReportCategoryStatus | ''
  parentId?: string
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface ReportCategoryVO {
  id: string
  companyId: string | null
  scopeType: string
  categoryCode: string
  categoryName: string
  parentId: string | null
  categoryPath: string | null
  categoryLevel: number | null
  sortOrder: number | null
  status: string
  remark: string | null
  createdBy: string | null
  createdAt: string | null
  updatedBy: string | null
  updatedAt: string | null
}

export interface ReportCategoryUpsertPayload {
  scopeType: ReportCategoryScopeType
  companyId?: string | null
  categoryCode: string
  categoryName: string
  parentId?: string | null
  sortOrder?: number | null
  remark?: string | null
  reason?: string | null
}

export interface ReportCategoryStatusPayload {
  companyId?: string | null
  targetStatus: ReportCategoryStatus
  reason?: string | null
}

export const REPORT_SCOPE_LABELS: Record<ReportCategoryScopeType, string> = {
  GROUP: '集团公共',
  COMPANY: '公司专属'
}

export const REPORT_SCOPE_OPTIONS: Array<{ value: ReportCategoryScopeType; label: string }> = [
  { value: 'GROUP', label: '集团公共' },
  { value: 'COMPANY', label: '公司专属' }
]

export const REPORT_CATEGORY_STATUS_LABELS: Record<ReportCategoryStatus, string> = {
  ACTIVE: '启用',
  INACTIVE: '停用'
}

export const REPORT_CATEGORY_STATUS_OPTIONS: Array<{
  value: ReportCategoryStatus
  label: string
}> = [
  { value: 'ACTIVE', label: '启用' },
  { value: 'INACTIVE', label: '停用' }
]

export function scopeTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return REPORT_SCOPE_LABELS[value as ReportCategoryScopeType] ?? value
}

export function categoryStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return REPORT_CATEGORY_STATUS_LABELS[value as ReportCategoryStatus] ?? value
}

export function categoryStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'INACTIVE') return 'info'
  return 'info'
}

/** 分类状态机：ACTIVE ⇄ INACTIVE */
export function allowedCategoryTargets(current?: string | null): ReportCategoryStatus[] {
  if (current === 'ACTIVE') return ['INACTIVE']
  if (current === 'INACTIVE') return ['ACTIVE']
  return []
}
