import type { TagType } from '@/utils/gad/common/display'

export type ResourceExportType = 'RESOURCE' | 'HISTORY' | 'ATTACHMENT_LIST'
export type ResourceExportStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'EXPIRED'

export interface ResourceExportTaskQuery {
  companyId: string
  exportType?: ResourceExportType | ''
  status?: ResourceExportStatus | ''
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface ResourceExportTaskVO {
  id: string
  companyId: string
  exportNo: string
  exportType: string
  querySnapshot: string | null
  fieldConfig: string | null
  permissionSnapshot: string | null
  maskConfig: string | null
  status: string
  operatorId: string | null
  requestedAt: string | null
  completedAt: string | null
  fileRelationId: string | null
  expireAt: string | null
  totalRows: number | null
  errorMessage: string | null
  createdAt: string | null
}

export interface ResourceExportTaskCreatePayload {
  companyId: string
  exportType: ResourceExportType
  querySnapshot: string
  fieldConfig: string
  permissionSnapshot: string
  maskConfig?: string | null
}

export interface ResourceExportTaskCompletePayload {
  totalRows: number | null
  fileRelationId: string
  expireAt: string
}

export interface ResourceExportTaskFailPayload {
  errorMessage: string
}

export const EXPORT_TYPE_OPTIONS: Array<{ value: ResourceExportType; label: string }> = [
  { value: 'RESOURCE', label: '资源档案' },
  { value: 'HISTORY', label: '资源历史' },
  { value: 'ATTACHMENT_LIST', label: '附件清单' }
]

export const EXPORT_STATUS_OPTIONS: Array<{ value: ResourceExportStatus; label: string }> = [
  { value: 'PENDING', label: '待处理' },
  { value: 'PROCESSING', label: '处理中' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'FAILED', label: '已失败' },
  { value: 'EXPIRED', label: '已过期' }
]

export const EXPORT_COMPLETABLE_STATUSES: string[] = ['PENDING', 'PROCESSING']
export const EXPORT_EXPIRABLE_STATUSES: string[] = ['PENDING', 'PROCESSING', 'COMPLETED']

const EXPORT_TYPE_LABELS: Record<string, string> = {
  RESOURCE: '资源档案',
  HISTORY: '资源历史',
  ATTACHMENT_LIST: '附件清单'
}

const EXPORT_STATUS_LABELS: Record<string, string> = {
  PENDING: '待处理',
  PROCESSING: '处理中',
  COMPLETED: '已完成',
  FAILED: '已失败',
  EXPIRED: '已过期'
}

const EXPORT_STATUS_TAG_TYPES: Record<string, TagType> = {
  PENDING: 'info',
  PROCESSING: 'warning',
  COMPLETED: 'success',
  FAILED: 'danger',
  EXPIRED: 'info'
}

export function exportTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return EXPORT_TYPE_LABELS[value] ?? value
}

export function exportStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return EXPORT_STATUS_LABELS[value] ?? value
}

export function exportStatusTagType(value?: string | null): TagType {
  if (!value) return 'info'
  return EXPORT_STATUS_TAG_TYPES[value] ?? 'info'
}
