import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ReportGroupSummaryBatchActionPayload,
  ReportGroupSummaryBatchCreatePayload,
  ReportGroupSummaryBatchQuery,
  ReportGroupSummaryBatchVO
} from '@/types/gad/report/snapshot-group-summary-batch'

/** GAD-11 集团汇总批次 API（`/gad/report/group-summary-batch`），集团级接口不含 companyId。 */

const BASE_URL = '/gad/report/group-summary-batch'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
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
  return `gad-report-group-summary-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

export async function listReportGroupSummaryBatches(
  query: ReportGroupSummaryBatchQuery
): Promise<PageResult<ReportGroupSummaryBatchVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      reportId: trimToNull(query.reportId) ?? undefined,
      periodCode: trimToNull(query.periodCode) ?? undefined,
      summaryMode: trimToNull(query.summaryMode) ?? undefined,
      summaryStatus: trimToNull(query.summaryStatus) ?? undefined,
      keyword: trimToNull(query.keyword) ?? undefined
    }
  })
  return normalizePage<ReportGroupSummaryBatchVO>(unwrapResponse<unknown>(response))
}

export async function getReportGroupSummaryBatch(
  id: Id
): Promise<ReportGroupSummaryBatchVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get'
  })
  return unwrapResponse<ReportGroupSummaryBatchVO>(response)
}

export async function createReportGroupSummaryBatch(
  data: ReportGroupSummaryBatchCreatePayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      reportId: data.reportId.trim(),
      periodCode: trimToNull(data.periodCode),
      summaryMode: data.summaryMode,
      baseCurrencyCode: trimToNull(data.baseCurrencyCode),
      exchangeRateDate: trimToNull(data.exchangeRateDate),
      companyCount: data.companyCount ?? null,
      reason: trimToNull(data.reason)
    },
    headers: idempotentHeaders()
  })
  return unwrapResponse<string>(response)
}

export async function completeReportGroupSummaryBatch(
  id: Id,
  payload?: ReportGroupSummaryBatchActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/complete`,
    method: 'post',
    params: { reason: trimToNull(payload?.reason) ?? undefined },
    data: { companyCount: payload?.companyCount ?? null },
    headers: idempotentHeaders()
  })
}

export async function failReportGroupSummaryBatch(
  id: Id,
  payload?: ReportGroupSummaryBatchActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/fail`,
    method: 'post',
    params: { reason: trimToNull(payload?.reason) ?? undefined },
    headers: idempotentHeaders()
  })
}
