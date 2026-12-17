import type { TagType } from '@/utils/gad/common/display'

/**
 * GAD-11 报表访问授权（gad_report_permission）类型契约。
 *
 * 同一 (companyId, reportId, principalType, principalId, permissionType) 唯一：
 * 已存在 ACTIVE 时重复授权会被拒绝；已存在 INACTIVE 时重新授予会复用并刷新数据范围与有效期。
 * 撤销仅允许 ACTIVE → INACTIVE；生效/失效时间在 JSON 体中按 `yyyy-MM-dd HH:mm:ss` 传递，
 * 且失效时间必须晚于生效时间。
 */
export type ReportPermissionPrincipalType = 'USER' | 'ROLE' | 'DEPARTMENT'
export type ReportPermissionType = 'VIEW' | 'EXPORT' | 'CONFIGURE' | 'SHARE'
export type ReportDataScopeType = 'INHERIT' | 'COMPANY' | 'GROUP' | 'DEPARTMENT' | 'SELF'
export type ReportPermissionStatus = 'ACTIVE' | 'INACTIVE'

export interface ReportPermissionQuery {
  companyId: string
  reportId?: string
  principalType?: ReportPermissionPrincipalType | ''
  principalId?: string
  permissionType?: ReportPermissionType | ''
  permissionStatus?: ReportPermissionStatus | ''
  pageNum: number
  pageSize: number
}

export interface ReportPermissionVO {
  id: string
  companyId: string | null
  reportId: string
  principalType: string
  principalId: string
  permissionType: string
  dataScopeType: string | null
  permissionStatus: string
  effectiveFrom: string | null
  effectiveTo: string | null
  grantedBy: string | null
  createdAt: string | null
}

export interface ReportPermissionGrantPayload {
  companyId?: string | null
  reportId: string
  principalType: ReportPermissionPrincipalType
  principalId: string
  permissionType: ReportPermissionType
  dataScopeType?: ReportDataScopeType | null
  /** yyyy-MM-dd HH:mm:ss */
  effectiveFrom?: string | null
  /** yyyy-MM-dd HH:mm:ss */
  effectiveTo?: string | null
  reason?: string | null
}

export interface ReportPermissionRevokePayload {
  companyId?: string | null
  reason?: string | null
}

export const PRINCIPAL_TYPE_LABELS: Record<ReportPermissionPrincipalType, string> = {
  USER: '用户',
  ROLE: '角色',
  DEPARTMENT: '部门'
}

export const PRINCIPAL_TYPE_OPTIONS: Array<{ value: ReportPermissionPrincipalType; label: string }> = [
  { value: 'USER', label: '用户' },
  { value: 'ROLE', label: '角色' },
  { value: 'DEPARTMENT', label: '部门' }
]

export const PERMISSION_TYPE_LABELS: Record<ReportPermissionType, string> = {
  VIEW: '查看',
  EXPORT: '导出',
  CONFIGURE: '配置',
  SHARE: '分享'
}

export const PERMISSION_TYPE_OPTIONS: Array<{ value: ReportPermissionType; label: string }> = [
  { value: 'VIEW', label: '查看' },
  { value: 'EXPORT', label: '导出' },
  { value: 'CONFIGURE', label: '配置' },
  { value: 'SHARE', label: '分享' }
]

export const DATA_SCOPE_TYPE_LABELS: Record<ReportDataScopeType, string> = {
  INHERIT: '继承',
  COMPANY: '本公司',
  GROUP: '集团',
  DEPARTMENT: '本部门',
  SELF: '仅本人'
}

export const DATA_SCOPE_TYPE_OPTIONS: Array<{ value: ReportDataScopeType; label: string }> = [
  { value: 'INHERIT', label: '继承' },
  { value: 'COMPANY', label: '本公司' },
  { value: 'GROUP', label: '集团' },
  { value: 'DEPARTMENT', label: '本部门' },
  { value: 'SELF', label: '仅本人' }
]

export const PERMISSION_STATUS_LABELS: Record<ReportPermissionStatus, string> = {
  ACTIVE: '生效中',
  INACTIVE: '已停用'
}

export const PERMISSION_STATUS_OPTIONS: Array<{ value: ReportPermissionStatus; label: string }> = [
  { value: 'ACTIVE', label: '生效中' },
  { value: 'INACTIVE', label: '已停用' }
]

export function principalTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return PRINCIPAL_TYPE_LABELS[value as ReportPermissionPrincipalType] ?? value
}

export function permissionTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return PERMISSION_TYPE_LABELS[value as ReportPermissionType] ?? value
}

export function dataScopeTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return DATA_SCOPE_TYPE_LABELS[value as ReportDataScopeType] ?? value
}

export function permissionStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return PERMISSION_STATUS_LABELS[value as ReportPermissionStatus] ?? value
}

export function permissionStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'INACTIVE') return 'info'
  return 'info'
}

export function canRevokePermission(status?: string | null): boolean {
  return status === 'ACTIVE'
}
