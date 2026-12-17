import type { TagType } from '@/utils/gad/common/display'

/** GAD-11 集团汇总批次（gad_report_group_summary_batch）类型契约，基路径 `/gad/report/group-summary-batch`。 */

export type ReportGroupSummaryMode = 'ORIGINAL_CURRENCY' | 'BASE_CURRENCY'
export type ReportGroupSummaryStatus = 'GENERATING' | 'SUCCESS' | 'FAILED'

export interface ReportGroupSummaryBatchQuery {
  pageNum: number
  pageSize: number
  reportId?: string
  periodCode?: string
  summaryMode?: string
  summaryStatus?: string
  keyword?: string
}

export interface ReportGroupSummaryBatchCreatePayload {
  reportId: string
  periodCode: string
  summaryMode: ReportGroupSummaryMode
  baseCurrencyCode?: string | null
  exchangeRateDate?: string | null
  companyCount?: number | null
  reason?: string | null
}

export interface ReportGroupSummaryBatchActionPayload {
  companyCount?: number | null
  reason?: string | null
}

export interface ReportGroupSummaryBatchVO {
  id: string
  summaryNo: string | null
  reportId: string | null
  periodCode: string | null
  summaryMode: string | null
  baseCurrencyCode: string | null
  exchangeRateDate: string | null
  companyCount: number | null
  summaryStatus: string | null
  generatedBy: string | null
  generatedAt: string | null
  createdAt: string | null
}

export const REPORT_GROUP_SUMMARY_MODE_LABELS: Record<ReportGroupSummaryMode, string> = {
  ORIGINAL_CURRENCY: '原币汇总',
  BASE_CURRENCY: '本位币汇总'
}

export const REPORT_GROUP_SUMMARY_MODE_OPTIONS: Array<{
  value: ReportGroupSummaryMode
  label: string
}> = [
  { value: 'ORIGINAL_CURRENCY', label: '原币汇总' },
  { value: 'BASE_CURRENCY', label: '本位币汇总' }
]

export const REPORT_GROUP_SUMMARY_STATUS_LABELS: Record<ReportGroupSummaryStatus, string> = {
  GENERATING: '生成中',
  SUCCESS: '成功',
  FAILED: '失败'
}

export const REPORT_GROUP_SUMMARY_STATUS_OPTIONS: Array<{
  value: ReportGroupSummaryStatus
  label: string
}> = [
  { value: 'GENERATING', label: '生成中' },
  { value: 'SUCCESS', label: '成功' },
  { value: 'FAILED', label: '失败' }
]

export function groupSummaryModeLabel(value?: string | null): string {
  if (!value) return '—'
  return REPORT_GROUP_SUMMARY_MODE_LABELS[value as ReportGroupSummaryMode] ?? value
}

export function groupSummaryStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return REPORT_GROUP_SUMMARY_STATUS_LABELS[value as ReportGroupSummaryStatus] ?? value
}

export function groupSummaryStatusTagType(value?: string | null): TagType {
  if (value === 'SUCCESS') return 'success'
  if (value === 'GENERATING') return 'warning'
  if (value === 'FAILED') return 'danger'
  return 'info'
}

/** 集团汇总批次状态机：GENERATING→SUCCESS/FAILED。 */
export function allowedGroupSummaryTargets(current?: string | null): ReportGroupSummaryStatus[] {
  if (current === 'GENERATING') return ['SUCCESS', 'FAILED']
  return []
}
