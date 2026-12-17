import type { TagType } from '@/utils/gad/common/display'

/** GAD-11 用户报表查询方案（gad_report_query_profile）类型契约，基路径 `/gad/report/query-profile`。 */

export type ReportQueryProfileVisibility = 'PRIVATE' | 'SHARED'
export type ReportQueryProfileStatus = 'ACTIVE' | 'INACTIVE'

export interface ReportQueryProfileQuery {
  companyId: string
  pageNum: number
  pageSize: number
  userId?: string
  reportId?: string
  profileStatus?: string
  visibility?: string
  keyword?: string
}

export interface ReportQueryProfileUpsertPayload {
  companyId: string
  reportId: string
  profileCode: string
  profileName: string
  isDefault: number
  filterConfig?: string | null
  columnConfig?: string | null
  sortConfig?: string | null
  groupConfig?: string | null
  chartConfig?: string | null
  visibility: ReportQueryProfileVisibility
  reason?: string | null
}

export interface ReportQueryProfileActionPayload {
  status?: string | null
  reason?: string | null
}

export interface ReportQueryProfileVO {
  id: string
  companyId: string | null
  userId: string | null
  reportId: string | null
  profileCode: string | null
  profileName: string | null
  isDefault: number | null
  filterConfig: string | null
  columnConfig: string | null
  sortConfig: string | null
  groupConfig: string | null
  chartConfig: string | null
  visibility: string | null
  profileStatus: string | null
  createdAt: string | null
  updatedAt: string | null
}

export const REPORT_QUERY_PROFILE_VISIBILITY_LABELS: Record<ReportQueryProfileVisibility, string> = {
  PRIVATE: '仅本人',
  SHARED: '共享'
}

export const REPORT_QUERY_PROFILE_VISIBILITY_OPTIONS: Array<{
  value: ReportQueryProfileVisibility
  label: string
}> = [
  { value: 'PRIVATE', label: '仅本人' },
  { value: 'SHARED', label: '共享' }
]

export const REPORT_QUERY_PROFILE_STATUS_LABELS: Record<ReportQueryProfileStatus, string> = {
  ACTIVE: '启用',
  INACTIVE: '停用'
}

export const REPORT_QUERY_PROFILE_STATUS_OPTIONS: Array<{
  value: ReportQueryProfileStatus
  label: string
}> = [
  { value: 'ACTIVE', label: '启用' },
  { value: 'INACTIVE', label: '停用' }
]

export function queryProfileVisibilityLabel(value?: string | null): string {
  if (!value) return '—'
  return REPORT_QUERY_PROFILE_VISIBILITY_LABELS[value as ReportQueryProfileVisibility] ?? value
}

export function queryProfileStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return REPORT_QUERY_PROFILE_STATUS_LABELS[value as ReportQueryProfileStatus] ?? value
}

export function queryProfileStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'INACTIVE') return 'info'
  return 'info'
}

export function queryProfileDefaultLabel(value?: number | null): string {
  if (value === 1) return '默认方案'
  if (value === 0) return '普通方案'
  return '—'
}

/** 查询方案状态机：ACTIVE ⇄ INACTIVE。 */
export function allowedQueryProfileTargets(current?: string | null): ReportQueryProfileStatus[] {
  if (current === 'ACTIVE') return ['INACTIVE']
  if (current === 'INACTIVE') return ['ACTIVE']
  return []
}
