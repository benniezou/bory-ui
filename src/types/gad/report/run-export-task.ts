import type { TagType } from '@/utils/gad/common/display'

/** GAD-11 报表导出任务（gad_report_export_task）类型契约，基路径 `/gad/report/export-task`。 */

export type ReportExportFormat = 'XLSX' | 'CSV' | 'PDF'
export type ReportExportTaskStatus =
  | 'PENDING'
  | 'RUNNING'
  | 'SUCCESS'
  | 'FAILED'
  | 'CANCELLED'
  | 'EXPIRED'

export interface ReportExportTaskQuery {
  companyId: string
  pageNum: number
  pageSize: number
  reportId?: string
  reportRunId?: string
  exportFormat?: string
  taskStatus?: string
  requestedBy?: string
  keyword?: string
}

export interface ReportExportTaskCreatePayload {
  companyId: string
  reportId: string
  reportRunId?: string | null
  exportFormat: ReportExportFormat
  exportParameters?: string | null
  fieldSnapshot: string
  permissionSnapshot: string
  maskingApplied: number
  reason?: string | null
}

export interface ReportExportTaskActionPayload {
  reason?: string | null
  fileRelationId?: string | null
  fileName?: string | null
  fileSize?: number | null
  expiresAt?: string | null
  errorMessage?: string | null
}

export interface ReportExportTaskVO {
  id: string
  companyId: string | null
  exportNo: string | null
  reportId: string | null
  reportRunId: string | null
  exportFormat: string | null
  exportParameters: string | null
  fieldSnapshot: string | null
  permissionSnapshot: string | null
  maskingApplied: number | null
  taskStatus: string | null
  fileRelationId: string | null
  fileName: string | null
  fileSize: number | null
  expiresAt: string | null
  errorMessage: string | null
  requestedBy: string | null
  requestedAt: string | null
  completedAt: string | null
}

export const REPORT_EXPORT_FORMAT_LABELS: Record<ReportExportFormat, string> = {
  XLSX: 'Excel(XLSX)',
  CSV: 'CSV',
  PDF: 'PDF'
}

export const REPORT_EXPORT_FORMAT_OPTIONS: Array<{
  value: ReportExportFormat
  label: string
}> = [
  { value: 'XLSX', label: 'Excel(XLSX)' },
  { value: 'CSV', label: 'CSV' },
  { value: 'PDF', label: 'PDF' }
]

export const REPORT_EXPORT_TASK_STATUS_LABELS: Record<ReportExportTaskStatus, string> = {
  PENDING: '待执行',
  RUNNING: '执行中',
  SUCCESS: '执行成功',
  FAILED: '执行失败',
  CANCELLED: '已取消',
  EXPIRED: '已过期'
}

export const REPORT_EXPORT_TASK_STATUS_OPTIONS: Array<{
  value: ReportExportTaskStatus
  label: string
}> = [
  { value: 'PENDING', label: '待执行' },
  { value: 'RUNNING', label: '执行中' },
  { value: 'SUCCESS', label: '执行成功' },
  { value: 'FAILED', label: '执行失败' },
  { value: 'CANCELLED', label: '已取消' },
  { value: 'EXPIRED', label: '已过期' }
]

export function exportFormatLabel(value?: string | null): string {
  if (!value) return '—'
  return REPORT_EXPORT_FORMAT_LABELS[value as ReportExportFormat] ?? value
}

export function exportTaskStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return REPORT_EXPORT_TASK_STATUS_LABELS[value as ReportExportTaskStatus] ?? value
}

export function exportTaskStatusTagType(value?: string | null): TagType {
  if (value === 'SUCCESS') return 'success'
  if (value === 'RUNNING') return 'warning'
  if (value === 'FAILED') return 'danger'
  return 'info'
}

export function maskingAppliedLabel(value?: number | null): string {
  if (value === 1) return '已脱敏'
  if (value === 0) return '未脱敏'
  return '—'
}

/** 导出任务状态机：PENDING→RUNNING/CANCELLED，RUNNING→SUCCESS/FAILED/CANCELLED，SUCCESS→EXPIRED。 */
export function allowedExportTaskTargets(current?: string | null): ReportExportTaskStatus[] {
  if (current === 'PENDING') return ['RUNNING', 'CANCELLED']
  if (current === 'RUNNING') return ['SUCCESS', 'FAILED', 'CANCELLED']
  if (current === 'SUCCESS') return ['EXPIRED']
  return []
}
