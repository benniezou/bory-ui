import type { TagType } from '@/utils/gad/common/display'

/**
 * GAD-11 报表访问审计（gad_report_access_audit）类型契约。
 *
 * 只追加，无修改/删除接口；accessResult 非 SUCCESS 时 failureReason 必填；
 * dataScopeSnapshot / parameterSummary 为合法 JSON（≤20000 字符）；
 * accessedAt 为 `yyyy-MM-dd HH:mm:ss`（缺省由服务端取当前时间）。
 */
export type ReportAccessType = 'VIEW' | 'QUERY' | 'EXPORT' | 'SHARE' | 'DOWNLOAD'
export type ReportAccessResult = 'SUCCESS' | 'DENIED' | 'FAILED'

export interface ReportAccessAuditQuery {
  companyId: string
  userId?: string
  reportId?: string
  reportRunId?: string
  accessType?: ReportAccessType | ''
  accessResult?: ReportAccessResult | ''
  /** yyyy-MM-dd HH:mm:ss（GET 时转为 ISO T 分隔） */
  accessedFrom?: string
  /** yyyy-MM-dd HH:mm:ss（GET 时转为 ISO T 分隔） */
  accessedTo?: string
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface ReportAccessAuditVO {
  id: string
  companyId: string | null
  userId: string | null
  reportId: string | null
  reportRunId: string | null
  accessType: string
  accessResult: string
  dataScopeSnapshot: string | null
  parameterSummary: string | null
  clientIp: string | null
  userAgent: string | null
  failureReason: string | null
  accessedAt: string | null
}

export interface ReportAccessAuditRecordPayload {
  companyId?: string | null
  userId?: string | null
  reportId?: string | null
  reportRunId?: string | null
  accessType: ReportAccessType
  accessResult: ReportAccessResult
  dataScopeSnapshot?: string | null
  parameterSummary?: string | null
  clientIp?: string | null
  userAgent?: string | null
  failureReason?: string | null
  /** yyyy-MM-dd HH:mm:ss */
  accessedAt?: string | null
  reason?: string | null
}

export const ACCESS_TYPE_LABELS: Record<ReportAccessType, string> = {
  VIEW: '查看',
  QUERY: '查询',
  EXPORT: '导出',
  SHARE: '分享',
  DOWNLOAD: '下载'
}

export const ACCESS_TYPE_OPTIONS: Array<{ value: ReportAccessType; label: string }> = [
  { value: 'VIEW', label: '查看' },
  { value: 'QUERY', label: '查询' },
  { value: 'EXPORT', label: '导出' },
  { value: 'SHARE', label: '分享' },
  { value: 'DOWNLOAD', label: '下载' }
]

export const ACCESS_RESULT_LABELS: Record<ReportAccessResult, string> = {
  SUCCESS: '成功',
  DENIED: '拒绝',
  FAILED: '失败'
}

export const ACCESS_RESULT_OPTIONS: Array<{ value: ReportAccessResult; label: string }> = [
  { value: 'SUCCESS', label: '成功' },
  { value: 'DENIED', label: '拒绝' },
  { value: 'FAILED', label: '失败' }
]

export function accessTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return ACCESS_TYPE_LABELS[value as ReportAccessType] ?? value
}

export function accessResultLabel(value?: string | null): string {
  if (!value) return '—'
  return ACCESS_RESULT_LABELS[value as ReportAccessResult] ?? value
}

export function accessResultTagType(value?: string | null): TagType {
  if (value === 'SUCCESS') return 'success'
  if (value === 'DENIED') return 'warning'
  if (value === 'FAILED') return 'danger'
  return 'info'
}

export function isFailureReasonRequired(accessResult?: string | null): boolean {
  return accessResult !== null && accessResult !== undefined && accessResult !== ''
    && accessResult !== 'SUCCESS'
}
