import type { TagType } from '@/utils/gad/common/display'

export type ResourceImportType = 'INDIVIDUAL' | 'BATCH' | 'SHARED'
export type ResourceImportStatus =
  | 'UPLOADED'
  | 'PRECHECKING'
  | 'ERROR'
  | 'READY'
  | 'CONFIRMED'
  | 'IMPORTING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED'
export type ResourceImportLineStatus =
  | 'PENDING'
  | 'VALID'
  | 'INVALID'
  | 'DUPLICATE'
  | 'CONFIRMED'
  | 'IMPORTED'
  | 'FAILED'

export interface ResourceImportBatchQuery {
  companyId: string
  importType?: ResourceImportType | ''
  status?: ResourceImportStatus | ''
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface ResourceImportLineVO {
  id: string
  batchId: string
  rowNo: number | null
  idempotencyKey: string | null
  originalRecordKey: string | null
  rawData: string | null
  normalizedData: string | null
  validationResult: string | null
  errorMessage: string | null
  duplicateResourceId: string | null
  createdResourceId: string | null
  status: string | null
  importedAt: string | null
  createdAt: string | null
}

export interface ResourceImportBatchVO {
  id: string
  companyId: string
  batchNo: string
  importType: string
  fileName: string
  fileRelationId: string | null
  fileHash: string | null
  totalRows: number | null
  validRows: number | null
  errorRows: number | null
  successRows: number | null
  status: string
  precheckAt: string | null
  confirmedBy: string | null
  confirmedAt: string | null
  completedAt: string | null
  operatorId: string | null
  errorReportFileId: string | null
  reconciliationResult: string | null
  createdAt: string | null
}

export interface ResourceImportBatchDetailVO extends ResourceImportBatchVO {
  lines: ResourceImportLineVO[]
}

export interface ResourceImportLinePayload {
  rowNo: number | null
  idempotencyKey: string
  originalRecordKey?: string | null
  rawData: string
  normalizedData?: string | null
  validationResult?: string | null
  errorMessage?: string | null
}

export interface ResourceImportBatchCreatePayload {
  companyId: string
  importType: ResourceImportType
  fileName: string
  fileRelationId?: string | null
  fileHash?: string | null
  lines?: ResourceImportLinePayload[]
}

export interface ResourceImportLinesPayload {
  lines: ResourceImportLinePayload[]
}

export const IMPORT_TYPE_OPTIONS: Array<{ value: ResourceImportType; label: string }> = [
  { value: 'INDIVIDUAL', label: '逐件资源' },
  { value: 'BATCH', label: '批量资源' },
  { value: 'SHARED', label: '共享资源' }
]

export const IMPORT_STATUS_OPTIONS: Array<{ value: ResourceImportStatus; label: string }> = [
  { value: 'UPLOADED', label: '已上传' },
  { value: 'PRECHECKING', label: '预检中' },
  { value: 'ERROR', label: '预检异常' },
  { value: 'READY', label: '预检就绪' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'IMPORTING', label: '导入中' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'FAILED', label: '已失败' },
  { value: 'CANCELLED', label: '已取消' }
]

export const IMPORT_LINE_STATUS_OPTIONS: Array<{ value: ResourceImportLineStatus; label: string }> = [
  { value: 'PENDING', label: '待校验' },
  { value: 'VALID', label: '校验通过' },
  { value: 'INVALID', label: '校验失败' },
  { value: 'DUPLICATE', label: '重复资源' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'IMPORTED', label: '已导入' },
  { value: 'FAILED', label: '导入失败' }
]

export const IMPORT_LINES_EDITABLE_STATUSES: string[] = ['UPLOADED', 'ERROR']
export const IMPORT_PRECHECKABLE_STATUSES: string[] = ['UPLOADED', 'ERROR']
export const IMPORT_CANCELLABLE_STATUSES: string[] = ['UPLOADED', 'ERROR', 'READY', 'CONFIRMED']

const IMPORT_TYPE_LABELS: Record<string, string> = {
  INDIVIDUAL: '逐件资源',
  BATCH: '批量资源',
  SHARED: '共享资源'
}

const IMPORT_STATUS_LABELS: Record<string, string> = {
  UPLOADED: '已上传',
  PRECHECKING: '预检中',
  ERROR: '预检异常',
  READY: '预检就绪',
  CONFIRMED: '已确认',
  IMPORTING: '导入中',
  COMPLETED: '已完成',
  FAILED: '已失败',
  CANCELLED: '已取消'
}

const IMPORT_LINE_STATUS_LABELS: Record<string, string> = {
  PENDING: '待校验',
  VALID: '校验通过',
  INVALID: '校验失败',
  DUPLICATE: '重复资源',
  CONFIRMED: '已确认',
  IMPORTED: '已导入',
  FAILED: '导入失败'
}

const IMPORT_STATUS_TAG_TYPES: Record<string, TagType> = {
  UPLOADED: 'info',
  PRECHECKING: 'warning',
  ERROR: 'danger',
  READY: 'success',
  CONFIRMED: 'warning',
  IMPORTING: 'warning',
  COMPLETED: 'success',
  FAILED: 'danger',
  CANCELLED: 'info'
}

const IMPORT_LINE_STATUS_TAG_TYPES: Record<string, TagType> = {
  PENDING: 'info',
  VALID: 'success',
  INVALID: 'danger',
  DUPLICATE: 'warning',
  CONFIRMED: 'warning',
  IMPORTED: 'success',
  FAILED: 'danger'
}

export function importTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return IMPORT_TYPE_LABELS[value] ?? value
}

export function importStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return IMPORT_STATUS_LABELS[value] ?? value
}

export function importStatusTagType(value?: string | null): TagType {
  if (!value) return 'info'
  return IMPORT_STATUS_TAG_TYPES[value] ?? 'info'
}

export function importLineStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return IMPORT_LINE_STATUS_LABELS[value] ?? value
}

export function importLineStatusTagType(value?: string | null): TagType {
  if (!value) return 'info'
  return IMPORT_LINE_STATUS_TAG_TYPES[value] ?? 'info'
}
