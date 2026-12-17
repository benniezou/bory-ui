import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ReportGroupSummaryLineAppendPayload,
  ReportGroupSummaryLineItemPayload,
  ReportGroupSummaryLineQuery,
  ReportGroupSummaryLineVO
} from '@/types/gad/report/snapshot-group-summary-line'

/** GAD-11 集团汇总明细 API（`/gad/report/group-summary-line`），写接口强制携带 Idempotency-Key。 */

const BASE_URL = '/gad/report/group-summary-line'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，集团汇总明细必须指定公司ID')
  }
  return value
}

function trimToNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-report-group-summary-line-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

export async function listReportGroupSummaryLines(
  query: ReportGroupSummaryLineQuery
): Promise<PageResult<ReportGroupSummaryLineVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      summaryBatchId: trimToNull(query.summaryBatchId) ?? undefined,
      currencyCode: trimToNull(query.currencyCode) ?? undefined
    }
  })
  return normalizePage<ReportGroupSummaryLineVO>(unwrapResponse<unknown>(response))
}

export async function getReportGroupSummaryLine(
  id: Id,
  companyId: Id
): Promise<ReportGroupSummaryLineVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ReportGroupSummaryLineVO>(response)
}

export async function appendReportGroupSummaryLines(
  data: ReportGroupSummaryLineAppendPayload
): Promise<string[]> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      summaryBatchId: data.summaryBatchId.trim(),
      reason: trimToNull(data.reason),
      items: data.items.map((item: ReportGroupSummaryLineItemPayload) => ({
        companyId: trimToNull(item.companyId),
        currencyCode: trimToNull(item.currencyCode),
        metricSnapshot: trimToNull(item.metricSnapshot),
        originalAmount: trimToNull(item.originalAmount),
        baseCurrencyCode: trimToNull(item.baseCurrencyCode),
        baseAmount: trimToNull(item.baseAmount),
        exchangeRate: trimToNull(item.exchangeRate)
      }))
    },
    headers: idempotentHeaders()
  })
  return normalizeRows<string>(unwrapResponse<unknown>(response))
}
