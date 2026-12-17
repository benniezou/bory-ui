import type { TagType } from '@/utils/gad/common/display'

export type ResourceInspectionType = 'PERIODIC' | 'TEMPORARY' | 'SAFETY' | 'OTHER'
export type ResourceInspectionResultStatus = 'PASS' | 'FAIL' | 'CONDITIONAL'
export type ResourceInspectionStatus = 'PLANNED' | 'PROCESSING' | 'COMPLETED' | 'CANCELLED'

export interface ResourceInspectionQuery {
  companyId: string
  resourceId?: string
  status?: ResourceInspectionStatus | ''
  inspectionType?: ResourceInspectionType | ''
  resultStatus?: ResourceInspectionResultStatus | ''
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface ResourceInspectionVO {
  id: string
  companyId: string
  inspectionNo: string
  resourceId: string
  inspectionType: string
  plannedAt: string | null
  inspectedAt: string | null
  inspectorId: string | null
  resultStatus: string
  findingDescription: string | null
  correctiveAction: string | null
  nextInspectionAt: string | null
  ruleVersion: number | null
  status: string
  createdAt: string | null
}

export interface ResourceInspectionUpsertPayload {
  companyId: string
  resourceId: string
  inspectionType: ResourceInspectionType
  plannedAt?: string | null
  inspectedAt?: string | null
  inspectorId?: string | null
  resultStatus: ResourceInspectionResultStatus
  findingDescription?: string | null
  correctiveAction?: string | null
  nextInspectionAt?: string | null
  ruleVersion?: number | null
}

export interface ResourceInspectionCancelPayload {
  reason?: string | null
}

export const INSPECTION_TYPE_OPTIONS: Array<{ value: ResourceInspectionType; label: string }> = [
  { value: 'PERIODIC', label: '周期检查' },
  { value: 'TEMPORARY', label: '临时检查' },
  { value: 'SAFETY', label: '安全检查' },
  { value: 'OTHER', label: '其他' }
]

export const INSPECTION_RESULT_STATUS_OPTIONS: Array<{
  value: ResourceInspectionResultStatus
  label: string
}> = [
  { value: 'PASS', label: '通过' },
  { value: 'FAIL', label: '不通过' },
  { value: 'CONDITIONAL', label: '有条件通过' }
]

export const INSPECTION_STATUS_OPTIONS: Array<{ value: ResourceInspectionStatus; label: string }> = [
  { value: 'PLANNED', label: '已计划' },
  { value: 'PROCESSING', label: '进行中' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'CANCELLED', label: '已取消' }
]

export const INSPECTION_FINDING_REQUIRED_RESULTS: string[] = ['FAIL', 'CONDITIONAL']

const INSPECTION_TYPE_LABELS: Record<string, string> = {
  PERIODIC: '周期检查',
  TEMPORARY: '临时检查',
  SAFETY: '安全检查',
  OTHER: '其他'
}

const INSPECTION_RESULT_STATUS_LABELS: Record<string, string> = {
  PASS: '通过',
  FAIL: '不通过',
  CONDITIONAL: '有条件通过'
}

const INSPECTION_STATUS_LABELS: Record<string, string> = {
  PLANNED: '已计划',
  PROCESSING: '进行中',
  COMPLETED: '已完成',
  CANCELLED: '已取消'
}

const INSPECTION_STATUS_TAG_TYPES: Record<string, TagType> = {
  PLANNED: 'info',
  PROCESSING: 'warning',
  COMPLETED: 'success',
  CANCELLED: 'info'
}

export function inspectionTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return INSPECTION_TYPE_LABELS[value] ?? value
}

export function inspectionResultStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return INSPECTION_RESULT_STATUS_LABELS[value] ?? value
}

export function inspectionResultStatusTagType(value?: string | null): TagType {
  if (value === 'PASS') return 'success'
  if (value === 'FAIL') return 'danger'
  if (value === 'CONDITIONAL') return 'warning'
  return 'info'
}

export function inspectionStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return INSPECTION_STATUS_LABELS[value] ?? value
}

export function inspectionStatusTagType(value?: string | null): TagType {
  if (!value) return 'info'
  return INSPECTION_STATUS_TAG_TYPES[value] ?? 'info'
}
