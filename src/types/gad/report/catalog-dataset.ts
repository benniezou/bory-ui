import type { TagType } from '@/utils/gad/common/display'

/**
 * GAD-11 报表数据集（gad_report_dataset）类型契约。
 *
 * 仅 DRAFT 可编辑且编辑后 datasetVersion +1；状态流转：
 * DRAFT → ACTIVE/INACTIVE、ACTIVE ⇄ INACTIVE；fieldConfig 必填 JSON 对象或数组。
 */
export type ReportDatasetScopeType = 'GROUP' | 'COMPANY'
export type ReportDatasetStatus = 'DRAFT' | 'ACTIVE' | 'INACTIVE'
export type ReportDatasetType = 'VIEW' | 'AGGREGATE' | 'SNAPSHOT' | 'API'
export type ReportRefreshMode = 'REALTIME' | 'SCHEDULED' | 'MANUAL'

export interface ReportDatasetQuery {
  companyId: string
  scopeType?: ReportDatasetScopeType | ''
  sourceDomain?: string
  datasetType?: ReportDatasetType | ''
  refreshMode?: ReportRefreshMode | ''
  datasetStatus?: ReportDatasetStatus | ''
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface ReportDatasetVO {
  id: string
  companyId: string | null
  scopeType: string
  datasetCode: string
  datasetName: string
  sourceDomain: string
  datasetType: string
  queryTemplate: string | null
  fieldConfig: string | null
  filterConfig: string | null
  permissionConfig: string | null
  refreshMode: string | null
  datasetVersion: number | null
  datasetStatus: string
  createdBy: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface ReportDatasetUpsertPayload {
  scopeType: ReportDatasetScopeType
  companyId?: string | null
  datasetCode: string
  datasetName: string
  sourceDomain: string
  datasetType: ReportDatasetType
  queryTemplate?: string | null
  fieldConfig: string
  filterConfig?: string | null
  permissionConfig?: string | null
  refreshMode?: ReportRefreshMode | null
  reason?: string | null
}

export interface ReportDatasetStatusPayload {
  companyId?: string | null
  targetStatus: ReportDatasetStatus
  reason?: string | null
}

export const DATASET_SCOPE_LABELS: Record<ReportDatasetScopeType, string> = {
  GROUP: '集团公共',
  COMPANY: '公司专属'
}

export const DATASET_SCOPE_OPTIONS: Array<{ value: ReportDatasetScopeType; label: string }> = [
  { value: 'GROUP', label: '集团公共' },
  { value: 'COMPANY', label: '公司专属' }
]

export const DATASET_TYPE_LABELS: Record<ReportDatasetType, string> = {
  VIEW: '视图',
  AGGREGATE: '聚合',
  SNAPSHOT: '快照',
  API: '接口'
}

export const DATASET_TYPE_OPTIONS: Array<{ value: ReportDatasetType; label: string }> = [
  { value: 'VIEW', label: '视图' },
  { value: 'AGGREGATE', label: '聚合' },
  { value: 'SNAPSHOT', label: '快照' },
  { value: 'API', label: '接口' }
]

export const REFRESH_MODE_LABELS: Record<ReportRefreshMode, string> = {
  REALTIME: '实时',
  SCHEDULED: '定时',
  MANUAL: '手动'
}

export const REFRESH_MODE_OPTIONS: Array<{ value: ReportRefreshMode; label: string }> = [
  { value: 'REALTIME', label: '实时' },
  { value: 'SCHEDULED', label: '定时' },
  { value: 'MANUAL', label: '手动' }
]

export const DATASET_STATUS_LABELS: Record<ReportDatasetStatus, string> = {
  DRAFT: '草稿',
  ACTIVE: '已生效',
  INACTIVE: '已停用'
}

export const DATASET_STATUS_OPTIONS: Array<{ value: ReportDatasetStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'ACTIVE', label: '已生效' },
  { value: 'INACTIVE', label: '已停用' }
]

export function datasetScopeLabel(value?: string | null): string {
  if (!value) return '—'
  return DATASET_SCOPE_LABELS[value as ReportDatasetScopeType] ?? value
}

export function datasetTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return DATASET_TYPE_LABELS[value as ReportDatasetType] ?? value
}

export function refreshModeLabel(value?: string | null): string {
  if (!value) return '—'
  return REFRESH_MODE_LABELS[value as ReportRefreshMode] ?? value
}

export function datasetStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return DATASET_STATUS_LABELS[value as ReportDatasetStatus] ?? value
}

export function datasetStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'DRAFT') return 'warning'
  if (value === 'INACTIVE') return 'info'
  return 'info'
}

/** 数据集状态机：DRAFT → ACTIVE/INACTIVE；ACTIVE ⇄ INACTIVE */
export function allowedDatasetTargets(current?: string | null): ReportDatasetStatus[] {
  if (current === 'DRAFT') return ['ACTIVE', 'INACTIVE']
  if (current === 'ACTIVE') return ['INACTIVE']
  if (current === 'INACTIVE') return ['ACTIVE']
  return []
}

export function canEditDataset(status?: string | null): boolean {
  return status === 'DRAFT'
}
