import type { TagType } from '@/utils/gad/common/display'

export type ResourceManagementMode = 'INDIVIDUAL' | 'BATCH' | 'SHARED'
export type ResourceConversionStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'COMPLETED'
  | 'CANCELLED'

export interface ResourceConversionQuery {
  companyId: string
  sourceResourceId?: string
  status?: ResourceConversionStatus | ''
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface ResourceConversionLineVO {
  id: string
  conversionId: string
  lineNo: number | null
  sourceResourceId: string
  targetResourceId: string | null
  convertedQty: string | null
  createdAt: string | null
}

export interface ResourceConversionVO {
  id: string
  companyId: string
  conversionNo: string
  sourceResourceId: string
  sourceMode: string
  targetMode: string
  sourceQty: string | null
  targetQty: string | null
  conversionReason: string | null
  status: string
  applicantId: string | null
  reviewerId: string | null
  reviewedAt: string | null
  reviewResult: string | null
  completedAt: string | null
  createdAt: string | null
  lines?: ResourceConversionLineVO[] | null
}

export interface ResourceConversionLinePayload {
  lineNo?: number
  sourceResourceId?: string | null
  convertedQty: number | null
}

export interface ResourceConversionUpsertPayload {
  companyId: string
  sourceResourceId: string
  sourceMode: ResourceManagementMode
  targetMode: ResourceManagementMode
  sourceQty: number | null
  targetQty: number | null
  conversionReason: string
  lines?: ResourceConversionLinePayload[]
}

export interface ResourceConversionReviewPayload {
  approved: boolean
  reviewOpinion?: string | null
}

export const MANAGEMENT_MODE_OPTIONS: Array<{ value: ResourceManagementMode; label: string }> = [
  { value: 'INDIVIDUAL', label: 'INDIVIDUAL（逐件）' },
  { value: 'BATCH', label: 'BATCH（批量）' },
  { value: 'SHARED', label: 'SHARED（共享）' }
]

export const CONVERSION_STATUS_OPTIONS: Array<{ value: ResourceConversionStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'SUBMITTED', label: '已提交' },
  { value: 'APPROVED', label: '审核通过' },
  { value: 'REJECTED', label: '已驳回' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'CANCELLED', label: '已取消' }
]

export const CONVERSION_CANCELLABLE_STATUSES: string[] = ['DRAFT', 'SUBMITTED', 'APPROVED']

const MANAGEMENT_MODE_LABELS: Record<string, string> = {
  INDIVIDUAL: '逐件',
  BATCH: '批量',
  SHARED: '共享'
}

const CONVERSION_STATUS_LABELS: Record<string, string> = {
  DRAFT: '草稿',
  SUBMITTED: '已提交',
  APPROVED: '审核通过',
  REJECTED: '已驳回',
  COMPLETED: '已完成',
  CANCELLED: '已取消'
}

const CONVERSION_STATUS_TAG_TYPES: Record<string, TagType> = {
  DRAFT: 'info',
  SUBMITTED: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
  COMPLETED: 'success',
  CANCELLED: 'info'
}

export function managementModeLabel(value?: string | null): string {
  if (!value) return '—'
  return MANAGEMENT_MODE_LABELS[value] ?? value
}

export function conversionStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return CONVERSION_STATUS_LABELS[value] ?? value
}

export function conversionStatusTagType(value?: string | null): TagType {
  if (!value) return 'info'
  return CONVERSION_STATUS_TAG_TYPES[value] ?? 'info'
}
