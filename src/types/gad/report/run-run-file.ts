import type { TagType } from '@/utils/gad/common/display'

/** GAD-11 报表运行结果文件（gad_report_run_file）类型契约，基路径 `/gad/report/run-file`。 */

export type ReportRunFileType = 'EXCEL' | 'PDF' | 'CSV' | 'IMAGE' | 'OTHER'
export type ReportRunFileStatus = 'ACTIVE' | 'INACTIVE'

export interface ReportRunFileQuery {
  companyId: string
  pageNum: number
  pageSize: number
  reportRunId?: string
  fileType?: string
  fileStatus?: string
}

export interface ReportRunFileBindPayload {
  companyId: string
  reportRunId: string
  fileRelationId: string
  fileType: ReportRunFileType
  fileName: string
  fileSize?: number | null
  expiresAt?: string | null
  reason?: string | null
}

export interface ReportRunFileActionPayload {
  reason?: string | null
}

export interface ReportRunFileVO {
  id: string
  companyId: string | null
  reportRunId: string | null
  fileRelationId: string | null
  fileType: string | null
  fileName: string | null
  fileSize: number | null
  fileStatus: string | null
  expiresAt: string | null
  expired: boolean | null
  createdAt: string | null
}

export const REPORT_RUN_FILE_TYPE_LABELS: Record<ReportRunFileType, string> = {
  EXCEL: 'Excel',
  PDF: 'PDF',
  CSV: 'CSV',
  IMAGE: '图片',
  OTHER: '其他'
}

export const REPORT_RUN_FILE_TYPE_OPTIONS: Array<{
  value: ReportRunFileType
  label: string
}> = [
  { value: 'EXCEL', label: 'Excel' },
  { value: 'PDF', label: 'PDF' },
  { value: 'CSV', label: 'CSV' },
  { value: 'IMAGE', label: '图片' },
  { value: 'OTHER', label: '其他' }
]

export const REPORT_RUN_FILE_STATUS_LABELS: Record<ReportRunFileStatus, string> = {
  ACTIVE: '有效',
  INACTIVE: '已失效'
}

export const REPORT_RUN_FILE_STATUS_OPTIONS: Array<{
  value: ReportRunFileStatus
  label: string
}> = [
  { value: 'ACTIVE', label: '有效' },
  { value: 'INACTIVE', label: '已失效' }
]

export function runFileTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return REPORT_RUN_FILE_TYPE_LABELS[value as ReportRunFileType] ?? value
}

export function runFileStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return REPORT_RUN_FILE_STATUS_LABELS[value as ReportRunFileStatus] ?? value
}

export function runFileStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'INACTIVE') return 'info'
  return 'info'
}
