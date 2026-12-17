import type { TagType } from '@/utils/gad/common/display'

/**
 * GAD-11 报表定义（gad_report_definition）类型契约。
 *
 * 仅 DRAFT 可编辑、发布（publish）与状态变更；编码/归属范围不可修改；
 * 状态流转：DRAFT →(publish)→ ACTIVE、ACTIVE ⇄ INACTIVE、DRAFT/ACTIVE/INACTIVE → ARCHIVED（终态）；
 * 仅 ACTIVE/INACTIVE 可升级新版本（version+1 并回到 DRAFT）。
 */
export type ReportDefinitionScopeType = 'GROUP' | 'COMPANY'
export type ReportType = 'TABLE' | 'CHART' | 'DASHBOARD' | 'DETAIL' | 'MIXED'
export type ReportDefinitionStatus = 'DRAFT' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED'

export interface ReportDefinitionQuery {
  companyId: string
  scopeType?: ReportDefinitionScopeType | ''
  categoryId?: string
  reportType?: ReportType | ''
  reportDomain?: string
  reportStatus?: ReportDefinitionStatus | ''
  permissionCode?: string
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface ReportDefinitionVO {
  id: string
  companyId: string | null
  scopeType: string
  reportCode: string
  reportName: string
  categoryId: string
  reportType: string
  reportDomain: string
  reportDescription: string | null
  datasetId: string | null
  reportConfig: string | null
  defaultParameters: string | null
  defaultSortConfig: string | null
  permissionCode: string | null
  version: number | null
  reportStatus: string
  publishedBy: string | null
  publishedAt: string | null
  createdBy: string | null
  createdAt: string | null
  updatedBy: string | null
  updatedAt: string | null
}

export interface ReportDefinitionUpsertPayload {
  scopeType: ReportDefinitionScopeType
  companyId?: string | null
  reportCode: string
  reportName: string
  categoryId: string
  reportType: ReportType
  reportDomain: string
  reportDescription?: string | null
  datasetId?: string | null
  reportConfig?: string | null
  defaultParameters?: string | null
  defaultSortConfig?: string | null
  permissionCode?: string | null
  reason?: string | null
}

export interface ReportDefinitionStatusPayload {
  companyId?: string | null
  targetStatus: ReportDefinitionStatus
  reason?: string | null
}

export interface ReportDefinitionPublishPayload {
  companyId?: string | null
  reason?: string | null
}

export interface ReportDefinitionNewVersionPayload {
  companyId?: string | null
  reason?: string | null
}

export const DEFINITION_SCOPE_LABELS: Record<ReportDefinitionScopeType, string> = {
  GROUP: '集团公共',
  COMPANY: '公司专属'
}

export const DEFINITION_SCOPE_OPTIONS: Array<{ value: ReportDefinitionScopeType; label: string }> = [
  { value: 'GROUP', label: '集团公共' },
  { value: 'COMPANY', label: '公司专属' }
]

export const REPORT_TYPE_LABELS: Record<ReportType, string> = {
  TABLE: '表格',
  CHART: '图表',
  DASHBOARD: '仪表盘',
  DETAIL: '明细',
  MIXED: '混合'
}

export const REPORT_TYPE_OPTIONS: Array<{ value: ReportType; label: string }> = [
  { value: 'TABLE', label: '表格' },
  { value: 'CHART', label: '图表' },
  { value: 'DASHBOARD', label: '仪表盘' },
  { value: 'DETAIL', label: '明细' },
  { value: 'MIXED', label: '混合' }
]

export const REPORT_DOMAIN_OPTIONS: Array<{ value: string; label: string }> = [
  'GAD-01',
  'GAD-02',
  'GAD-03',
  'GAD-04',
  'GAD-05',
  'GAD-06',
  'GAD-07',
  'GAD-08',
  'GAD-09',
  'GAD-10',
  'GAD-11'
].map((value) => ({ value, label: value }))

export const REPORT_DEFINITION_STATUS_LABELS: Record<ReportDefinitionStatus, string> = {
  DRAFT: '草稿',
  ACTIVE: '已发布',
  INACTIVE: '已停用',
  ARCHIVED: '已归档'
}

export const REPORT_DEFINITION_STATUS_OPTIONS: Array<{
  value: ReportDefinitionStatus
  label: string
}> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'ACTIVE', label: '已发布' },
  { value: 'INACTIVE', label: '已停用' },
  { value: 'ARCHIVED', label: '已归档' }
]

export function definitionScopeLabel(value?: string | null): string {
  if (!value) return '—'
  return DEFINITION_SCOPE_LABELS[value as ReportDefinitionScopeType] ?? value
}

export function reportTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return REPORT_TYPE_LABELS[value as ReportType] ?? value
}

export function definitionStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return REPORT_DEFINITION_STATUS_LABELS[value as ReportDefinitionStatus] ?? value
}

export function definitionStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'DRAFT') return 'warning'
  if (value === 'ARCHIVED') return 'danger'
  if (value === 'INACTIVE') return 'info'
  return 'info'
}

export function canEditDefinition(status?: string | null): boolean {
  return status === 'DRAFT'
}

export function canPublishDefinition(status?: string | null): boolean {
  return status === 'DRAFT'
}

export function canNewVersionDefinition(status?: string | null): boolean {
  return status === 'ACTIVE' || status === 'INACTIVE'
}

/**
 * 状态接口允许的目标状态（DRAFT→ACTIVE 必须走发布接口，不在状态接口中提供）：
 * DRAFT → ARCHIVED；ACTIVE ⇄ INACTIVE 且可 → ARCHIVED；ARCHIVED 为终态。
 */
export function allowedDefinitionTargets(current?: string | null): ReportDefinitionStatus[] {
  if (current === 'DRAFT') return ['ARCHIVED']
  if (current === 'ACTIVE') return ['INACTIVE', 'ARCHIVED']
  if (current === 'INACTIVE') return ['ACTIVE', 'ARCHIVED']
  return []
}
