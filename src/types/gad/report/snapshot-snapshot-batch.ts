import type { TagType } from '@/utils/gad/common/display'

/** GAD-11 统计快照批次（gad_report_snapshot_batch）类型契约，基路径 `/gad/report/snapshot-batch`。 */

export type ReportSnapshotType = 'DAILY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY' | 'MANUAL'
export type ReportSnapshotCurrencyView = 'ORIGINAL' | 'BASE'
export type ReportSnapshotStatus = 'GENERATING' | 'SUCCESS' | 'FAILED' | 'SUPERSEDED'

export interface ReportSnapshotBatchQuery {
  companyId: string
  pageNum: number
  pageSize: number
  snapshotDomain?: string
  snapshotType?: string
  periodCode?: string
  snapshotStatus?: string
  currencyView?: string
  keyword?: string
}

export interface ReportSnapshotBatchCreatePayload {
  companyId?: string | null
  snapshotDomain: string
  snapshotType: ReportSnapshotType
  periodCode: string
  dataCutoffAt: string
  currencyView: ReportSnapshotCurrencyView
  baseCurrencyCode?: string | null
  exchangeRateDate?: string | null
  reason?: string | null
}

export interface ReportSnapshotBatchActionPayload {
  recordCount?: number | null
  errorMessage?: string | null
  reason?: string | null
}

export interface ReportSnapshotBatchVO {
  id: string
  companyId: string | null
  snapshotNo: string | null
  snapshotDomain: string | null
  snapshotType: string | null
  periodCode: string | null
  dataCutoffAt: string | null
  currencyView: string | null
  baseCurrencyCode: string | null
  exchangeRateDate: string | null
  snapshotStatus: string | null
  recordCount: number | null
  errorMessage: string | null
  generatedBy: string | null
  generatedAt: string | null
  createdAt: string | null
}

export const REPORT_SNAPSHOT_TYPE_LABELS: Record<ReportSnapshotType, string> = {
  DAILY: '日快照',
  MONTHLY: '月快照',
  QUARTERLY: '季度快照',
  YEARLY: '年度快照',
  MANUAL: '手工快照'
}

export const REPORT_SNAPSHOT_TYPE_OPTIONS: Array<{
  value: ReportSnapshotType
  label: string
}> = [
  { value: 'DAILY', label: '日快照' },
  { value: 'MONTHLY', label: '月快照' },
  { value: 'QUARTERLY', label: '季度快照' },
  { value: 'YEARLY', label: '年度快照' },
  { value: 'MANUAL', label: '手工快照' }
]

export const REPORT_SNAPSHOT_CURRENCY_VIEW_LABELS: Record<ReportSnapshotCurrencyView, string> = {
  ORIGINAL: '原币视图',
  BASE: '折算视图'
}

export const REPORT_SNAPSHOT_CURRENCY_VIEW_OPTIONS: Array<{
  value: ReportSnapshotCurrencyView
  label: string
}> = [
  { value: 'ORIGINAL', label: '原币视图' },
  { value: 'BASE', label: '折算视图' }
]

export const REPORT_SNAPSHOT_STATUS_LABELS: Record<ReportSnapshotStatus, string> = {
  GENERATING: '生成中',
  SUCCESS: '成功',
  FAILED: '失败',
  SUPERSEDED: '已被取代'
}

export const REPORT_SNAPSHOT_STATUS_OPTIONS: Array<{
  value: ReportSnapshotStatus
  label: string
}> = [
  { value: 'GENERATING', label: '生成中' },
  { value: 'SUCCESS', label: '成功' },
  { value: 'FAILED', label: '失败' },
  { value: 'SUPERSEDED', label: '已被取代' }
]

export function snapshotTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return REPORT_SNAPSHOT_TYPE_LABELS[value as ReportSnapshotType] ?? value
}

export function snapshotCurrencyViewLabel(value?: string | null): string {
  if (!value) return '—'
  return REPORT_SNAPSHOT_CURRENCY_VIEW_LABELS[value as ReportSnapshotCurrencyView] ?? value
}

export function snapshotStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return REPORT_SNAPSHOT_STATUS_LABELS[value as ReportSnapshotStatus] ?? value
}

export function snapshotStatusTagType(value?: string | null): TagType {
  if (value === 'SUCCESS') return 'success'
  if (value === 'GENERATING') return 'warning'
  if (value === 'FAILED') return 'danger'
  return 'info'
}

export function snapshotScopeLabel(companyId?: string | null): string {
  return companyId ? `公司 ${companyId}` : '集团级'
}

/** 快照批次状态机：GENERATING→SUCCESS/FAILED，SUCCESS→SUPERSEDED（由系统自动完成）。 */
export function allowedSnapshotTargets(current?: string | null): ReportSnapshotStatus[] {
  if (current === 'GENERATING') return ['SUCCESS', 'FAILED']
  return []
}
