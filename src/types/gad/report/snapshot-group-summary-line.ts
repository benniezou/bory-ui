/** GAD-11 集团汇总明细（gad_report_group_summary_line）类型契约，基路径 `/gad/report/group-summary-line`。 */

export interface ReportGroupSummaryLineQuery {
  companyId: string
  pageNum: number
  pageSize: number
  summaryBatchId?: string
  currencyCode?: string
}

export interface ReportGroupSummaryLineItemPayload {
  companyId: string
  currencyCode: string
  metricSnapshot: string
  originalAmount?: string | null
  baseCurrencyCode?: string | null
  baseAmount?: string | null
  exchangeRate?: string | null
}

export interface ReportGroupSummaryLineAppendPayload {
  summaryBatchId: string
  reason?: string | null
  items: ReportGroupSummaryLineItemPayload[]
}

export interface ReportGroupSummaryLineVO {
  id: string
  summaryBatchId: string | null
  companyId: string | null
  currencyCode: string | null
  metricSnapshot: string | null
  originalAmount: string | null
  baseCurrencyCode: string | null
  baseAmount: string | null
  exchangeRate: string | null
  createdAt: string | null
}

export const REPORT_GROUP_SUMMARY_LINE_MAX_ITEMS = 500
