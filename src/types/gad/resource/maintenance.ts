import type { TagType } from '@/utils/gad/common/display'

export type ResourceMaintenanceType =
  | 'PREVENTIVE'
  | 'REPAIR'
  | 'INSPECTION'
  | 'CALIBRATION'
  | 'OTHER'
export type ResourceMaintenanceSourceType = 'SCHEDULED' | 'TEMPORARY' | 'FAULT'
export type ResourceMaintenanceStatus =
  | 'DRAFT'
  | 'PLANNED'
  | 'PROCESSING'
  | 'WAIT_ACCEPTANCE'
  | 'COMPLETED'
  | 'CANCELLED'
export type ResourceMaintenanceLineResultStatus = 'PASS' | 'FAIL' | 'NA'

export interface ResourceMaintenanceQuery {
  companyId: string
  resourceId?: string
  status?: ResourceMaintenanceStatus | ''
  maintenanceType?: ResourceMaintenanceType | ''
  sourceType?: ResourceMaintenanceSourceType | ''
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface ResourceMaintenanceLineVO {
  id: string
  maintenanceId: string
  lineNo: number | null
  itemCode: string
  itemName: string
  standardDesc: string | null
  resultDesc: string | null
  resultStatus: string | null
  costAmount: string | null
  remark: string | null
  createdAt: string | null
}

export interface ResourceMaintenanceVO {
  id: string
  companyId: string
  maintenanceNo: string
  resourceId: string
  maintenanceType: string
  sourceType: string
  planStartAt: string | null
  planEndAt: string | null
  actualStartAt: string | null
  actualEndAt: string | null
  providerId: string | null
  responsibleId: string | null
  maintenanceContent: string | null
  resultDescription: string | null
  costAmount: string | null
  currencyCode: string | null
  status: string
  acceptedBy: string | null
  acceptedAt: string | null
  ruleVersion: number | null
  createdBy: string | null
  createdAt: string | null
  updatedAt: string | null
  lines?: ResourceMaintenanceLineVO[] | null
}

export interface ResourceMaintenanceLinePayload {
  itemCode: string
  itemName: string
  standardDesc?: string | null
  resultDesc?: string | null
  resultStatus?: ResourceMaintenanceLineResultStatus | null
  costAmount?: number | null
  remark?: string | null
}

export interface ResourceMaintenanceUpsertPayload {
  companyId: string
  resourceId: string
  maintenanceType: ResourceMaintenanceType
  sourceType: ResourceMaintenanceSourceType
  planStartAt?: string | null
  planEndAt?: string | null
  providerId?: string | null
  responsibleId?: string | null
  maintenanceContent?: string | null
  resultDescription?: string | null
  costAmount?: number | null
  currencyCode?: string | null
  ruleVersion?: number | null
  lines?: ResourceMaintenanceLinePayload[]
}

export interface ResourceMaintenanceLinesPayload {
  lines: ResourceMaintenanceLinePayload[]
}

export interface ResourceMaintenanceFinishPayload {
  resultDescription: string
}

export interface ResourceMaintenanceCancelPayload {
  reason: string
}

export const MAINTENANCE_TYPE_OPTIONS: Array<{ value: ResourceMaintenanceType; label: string }> = [
  { value: 'PREVENTIVE', label: '预防性维护' },
  { value: 'REPAIR', label: '维修' },
  { value: 'INSPECTION', label: '检查' },
  { value: 'CALIBRATION', label: '校准' },
  { value: 'OTHER', label: '其他' }
]

export const MAINTENANCE_SOURCE_TYPE_OPTIONS: Array<{
  value: ResourceMaintenanceSourceType
  label: string
}> = [
  { value: 'SCHEDULED', label: '计划安排' },
  { value: 'TEMPORARY', label: '临时发起' },
  { value: 'FAULT', label: '故障触发' }
]

export const MAINTENANCE_STATUS_OPTIONS: Array<{ value: ResourceMaintenanceStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'PLANNED', label: '已计划' },
  { value: 'PROCESSING', label: '处理中' },
  { value: 'WAIT_ACCEPTANCE', label: '待验收' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'CANCELLED', label: '已取消' }
]

export const MAINTENANCE_LINE_RESULT_STATUS_OPTIONS: Array<{
  value: ResourceMaintenanceLineResultStatus
  label: string
}> = [
  { value: 'PASS', label: '合格' },
  { value: 'FAIL', label: '不合格' },
  { value: 'NA', label: '不适用' }
]

export const MAINTENANCE_CANCELLABLE_STATUSES: string[] = ['DRAFT', 'PLANNED', 'PROCESSING']
export const MAINTENANCE_LINES_EDITABLE_STATUSES: string[] = ['DRAFT', 'PLANNED']

const MAINTENANCE_TYPE_LABELS: Record<string, string> = {
  PREVENTIVE: '预防性维护',
  REPAIR: '维修',
  INSPECTION: '检查',
  CALIBRATION: '校准',
  OTHER: '其他'
}

const MAINTENANCE_SOURCE_TYPE_LABELS: Record<string, string> = {
  SCHEDULED: '计划安排',
  TEMPORARY: '临时发起',
  FAULT: '故障触发'
}

const MAINTENANCE_STATUS_LABELS: Record<string, string> = {
  DRAFT: '草稿',
  PLANNED: '已计划',
  PROCESSING: '处理中',
  WAIT_ACCEPTANCE: '待验收',
  COMPLETED: '已完成',
  CANCELLED: '已取消'
}

const MAINTENANCE_LINE_RESULT_LABELS: Record<string, string> = {
  PASS: '合格',
  FAIL: '不合格',
  NA: '不适用'
}

const MAINTENANCE_STATUS_TAG_TYPES: Record<string, TagType> = {
  DRAFT: 'info',
  PLANNED: 'warning',
  PROCESSING: 'warning',
  WAIT_ACCEPTANCE: 'warning',
  COMPLETED: 'success',
  CANCELLED: 'info'
}

export function maintenanceTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return MAINTENANCE_TYPE_LABELS[value] ?? value
}

export function maintenanceSourceTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return MAINTENANCE_SOURCE_TYPE_LABELS[value] ?? value
}

export function maintenanceStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return MAINTENANCE_STATUS_LABELS[value] ?? value
}

export function maintenanceStatusTagType(value?: string | null): TagType {
  if (!value) return 'info'
  return MAINTENANCE_STATUS_TAG_TYPES[value] ?? 'info'
}

export function maintenanceLineResultStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return MAINTENANCE_LINE_RESULT_LABELS[value] ?? value
}
