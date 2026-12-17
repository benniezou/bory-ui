import type { TagType } from '@/utils/gad/common/display'

/**
 * GAD-11 报表指标（gad_report_metric）类型契约。
 *
 * expressionConfig 必填合法 JSON 对象/数组且不含分号、SQL 注释与 SQL 关键字；
 * precisionScale 范围 0~10（默认 2）；编辑时 metricVersion 如传入必须与当前版本一致（乐观锁），
 * 更新成功后 metricVersion +1；状态仅 ACTIVE ⇄ INACTIVE。
 */
export type ReportMetricScopeType = 'GROUP' | 'COMPANY'
export type ReportMetricType = 'COUNT' | 'SUM' | 'AVG' | 'RATIO' | 'RATE' | 'DURATION'
export type ReportCurrencyMode = 'NONE' | 'ORIGINAL' | 'BASE'
export type ReportMetricStatus = 'ACTIVE' | 'INACTIVE'

export interface ReportMetricQuery {
  companyId: string
  scopeType?: ReportMetricScopeType | ''
  metricDomain?: string
  metricType?: ReportMetricType | ''
  datasetId?: string
  currencyMode?: ReportCurrencyMode | ''
  metricStatus?: ReportMetricStatus | ''
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface ReportMetricVO {
  id: string
  companyId: string | null
  scopeType: string
  metricCode: string
  metricName: string
  metricDomain: string
  metricType: string
  datasetId: string
  expressionConfig: string
  unitName: string | null
  precisionScale: number | null
  currencyMode: string | null
  metricDescription: string | null
  metricVersion: number | null
  metricStatus: string
  createdBy: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface ReportMetricUpsertPayload {
  scopeType: ReportMetricScopeType
  companyId?: string | null
  metricCode: string
  metricName: string
  metricDomain: string
  metricType: ReportMetricType
  datasetId: string
  expressionConfig: string
  unitName?: string | null
  precisionScale?: number | null
  currencyMode?: ReportCurrencyMode | null
  metricDescription?: string | null
  metricVersion?: number | null
  reason?: string | null
}

export interface ReportMetricStatusPayload {
  companyId?: string | null
  targetStatus: ReportMetricStatus
  reason?: string | null
}

export const METRIC_SCOPE_LABELS: Record<ReportMetricScopeType, string> = {
  GROUP: '集团公共',
  COMPANY: '公司专属'
}

export const METRIC_SCOPE_OPTIONS: Array<{ value: ReportMetricScopeType; label: string }> = [
  { value: 'GROUP', label: '集团公共' },
  { value: 'COMPANY', label: '公司专属' }
]

export const METRIC_TYPE_LABELS: Record<ReportMetricType, string> = {
  COUNT: '计数',
  SUM: '求和',
  AVG: '平均',
  RATIO: '比例',
  RATE: '比率',
  DURATION: '时长'
}

export const METRIC_TYPE_OPTIONS: Array<{ value: ReportMetricType; label: string }> = [
  { value: 'COUNT', label: '计数' },
  { value: 'SUM', label: '求和' },
  { value: 'AVG', label: '平均' },
  { value: 'RATIO', label: '比例' },
  { value: 'RATE', label: '比率' },
  { value: 'DURATION', label: '时长' }
]

export const CURRENCY_MODE_LABELS: Record<ReportCurrencyMode, string> = {
  NONE: '不涉及币种',
  ORIGINAL: '原币',
  BASE: '本位币'
}

export const CURRENCY_MODE_OPTIONS: Array<{ value: ReportCurrencyMode; label: string }> = [
  { value: 'NONE', label: '不涉及币种' },
  { value: 'ORIGINAL', label: '原币' },
  { value: 'BASE', label: '本位币' }
]

export const METRIC_STATUS_LABELS: Record<ReportMetricStatus, string> = {
  ACTIVE: '启用',
  INACTIVE: '停用'
}

export const METRIC_STATUS_OPTIONS: Array<{ value: ReportMetricStatus; label: string }> = [
  { value: 'ACTIVE', label: '启用' },
  { value: 'INACTIVE', label: '停用' }
]

export function metricScopeLabel(value?: string | null): string {
  if (!value) return '—'
  return METRIC_SCOPE_LABELS[value as ReportMetricScopeType] ?? value
}

export function metricTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return METRIC_TYPE_LABELS[value as ReportMetricType] ?? value
}

export function currencyModeLabel(value?: string | null): string {
  if (!value) return '—'
  return CURRENCY_MODE_LABELS[value as ReportCurrencyMode] ?? value
}

export function metricStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return METRIC_STATUS_LABELS[value as ReportMetricStatus] ?? value
}

export function metricStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'INACTIVE') return 'info'
  return 'info'
}

/** 指标状态机：ACTIVE ⇄ INACTIVE */
export function allowedMetricTargets(current?: string | null): ReportMetricStatus[] {
  if (current === 'ACTIVE') return ['INACTIVE']
  if (current === 'INACTIVE') return ['ACTIVE']
  return []
}
