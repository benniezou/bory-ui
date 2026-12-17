import type { TagType } from '@/utils/gad/common/display'

/** GAD-11 报表运行记录（gad_report_run）类型契约，基路径 `/gad/report/run`。 */

export type ReportRunExecutionType = 'MANUAL' | 'SCHEDULED' | 'SUBSCRIPTION'
export type ReportRunCurrencyView = 'ORIGINAL' | 'BASE' | 'MIXED'
export type ReportRunStatus = 'PENDING' | 'RUNNING' | 'SUCCESS' | 'FAILED' | 'CANCELLED'

export interface ReportRunQuery {
  companyId: string
  pageNum: number
  pageSize: number
  reportId?: string
  executedBy?: string
  executionType?: string
  executionStatus?: string
  keyword?: string
}

export interface ReportRunCreatePayload {
  companyId: string
  reportId: string
  reportVersion?: number | null
  datasetId?: string | null
  executionType: ReportRunExecutionType
  queryParameters?: string | null
  dataScopeSnapshot?: string | null
  currencyView?: ReportRunCurrencyView
  baseCurrencyCode?: string | null
  exchangeRateDate?: string | null
  reason?: string | null
}

export interface ReportRunActionPayload {
  reason?: string | null
  resultCount?: number | null
  executionDurationMs?: number | null
  errorMessage?: string | null
}

export interface ReportRunVO {
  id: string
  companyId: string | null
  runNo: string | null
  reportId: string | null
  reportVersion: number | null
  datasetId: string | null
  executionType: string | null
  queryParameters: string | null
  dataScopeSnapshot: string | null
  currencyView: string | null
  baseCurrencyCode: string | null
  exchangeRateDate: string | null
  executionStatus: string | null
  resultCount: number | null
  executionDurationMs: number | null
  errorMessage: string | null
  executedBy: string | null
  startedAt: string | null
  completedAt: string | null
  createdAt: string | null
}

export const REPORT_RUN_EXECUTION_TYPE_LABELS: Record<ReportRunExecutionType, string> = {
  MANUAL: '手工执行',
  SCHEDULED: '定时计划',
  SUBSCRIPTION: '订阅触发'
}

export const REPORT_RUN_EXECUTION_TYPE_OPTIONS: Array<{
  value: ReportRunExecutionType
  label: string
}> = [
  { value: 'MANUAL', label: '手工执行' },
  { value: 'SCHEDULED', label: '定时计划' },
  { value: 'SUBSCRIPTION', label: '订阅触发' }
]

export const REPORT_RUN_CURRENCY_VIEW_LABELS: Record<ReportRunCurrencyView, string> = {
  ORIGINAL: '原始币种',
  BASE: '本位币',
  MIXED: '混合币种'
}

export const REPORT_RUN_CURRENCY_VIEW_OPTIONS: Array<{
  value: ReportRunCurrencyView
  label: string
}> = [
  { value: 'ORIGINAL', label: '原始币种' },
  { value: 'BASE', label: '本位币' },
  { value: 'MIXED', label: '混合币种' }
]

export const REPORT_RUN_STATUS_LABELS: Record<ReportRunStatus, string> = {
  PENDING: '待执行',
  RUNNING: '执行中',
  SUCCESS: '执行成功',
  FAILED: '执行失败',
  CANCELLED: '已取消'
}

export const REPORT_RUN_STATUS_OPTIONS: Array<{ value: ReportRunStatus; label: string }> = [
  { value: 'PENDING', label: '待执行' },
  { value: 'RUNNING', label: '执行中' },
  { value: 'SUCCESS', label: '执行成功' },
  { value: 'FAILED', label: '执行失败' },
  { value: 'CANCELLED', label: '已取消' }
]

export function runExecutionTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return REPORT_RUN_EXECUTION_TYPE_LABELS[value as ReportRunExecutionType] ?? value
}

export function runCurrencyViewLabel(value?: string | null): string {
  if (!value) return '—'
  return REPORT_RUN_CURRENCY_VIEW_LABELS[value as ReportRunCurrencyView] ?? value
}

export function runStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return REPORT_RUN_STATUS_LABELS[value as ReportRunStatus] ?? value
}

export function runStatusTagType(value?: string | null): TagType {
  if (value === 'SUCCESS') return 'success'
  if (value === 'RUNNING') return 'warning'
  if (value === 'FAILED') return 'danger'
  return 'info'
}

/** 报表运行状态机：PENDING→RUNNING/CANCELLED，RUNNING→SUCCESS/FAILED/CANCELLED。 */
export function allowedRunTargets(current?: string | null): ReportRunStatus[] {
  if (current === 'PENDING') return ['RUNNING', 'CANCELLED']
  if (current === 'RUNNING') return ['SUCCESS', 'FAILED', 'CANCELLED']
  return []
}
