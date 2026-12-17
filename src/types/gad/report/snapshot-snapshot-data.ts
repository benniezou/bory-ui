/** GAD-11 统计快照明细（gad_report_snapshot_data）类型契约，基路径 `/gad/report/snapshot-data`。 */

export interface ReportSnapshotDataQuery {
  companyId: string
  pageNum: number
  pageSize: number
  snapshotBatchId?: string
  dimensionKey?: string
  currencyCode?: string
}

export interface ReportSnapshotDataItemPayload {
  companyId?: string | null
  dimensionKey: string
  dimensionSnapshot: string
  metricSnapshot: string
  currencyCode?: string | null
  originalAmount?: string | null
  baseCurrencyCode?: string | null
  baseAmount?: string | null
  exchangeRate?: string | null
}

export interface ReportSnapshotDataAppendPayload {
  snapshotBatchId: string
  reason?: string | null
  items: ReportSnapshotDataItemPayload[]
}

export interface ReportSnapshotDataVO {
  id: string
  snapshotBatchId: string | null
  companyId: string | null
  dimensionKey: string | null
  dimensionSnapshot: string | null
  metricSnapshot: string | null
  currencyCode: string | null
  originalAmount: string | null
  baseCurrencyCode: string | null
  baseAmount: string | null
  exchangeRate: string | null
  createdAt: string | null
}

export const REPORT_SNAPSHOT_APPEND_MAX_ITEMS = 500
