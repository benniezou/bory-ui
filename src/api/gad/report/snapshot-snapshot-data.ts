import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ReportSnapshotDataAppendPayload,
  ReportSnapshotDataItemPayload,
  ReportSnapshotDataQuery,
  ReportSnapshotDataVO
} from '@/types/gad/report/snapshot-snapshot-data'

/** GAD-11 统计快照明细 API（`/gad/report/snapshot-data`），写接口强制携带 Idempotency-Key。 */

const BASE_URL = '/gad/report/snapshot-data'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，统计快照明细必须按公司隔离')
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
  return `gad-report-snapshot-data-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

export async function listReportSnapshotData(
  query: ReportSnapshotDataQuery
): Promise<PageResult<ReportSnapshotDataVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      snapshotBatchId: trimToNull(query.snapshotBatchId) ?? undefined,
      dimensionKey: trimToNull(query.dimensionKey) ?? undefined,
      currencyCode: trimToNull(query.currencyCode) ?? undefined
    }
  })
  return normalizePage<ReportSnapshotDataVO>(unwrapResponse<unknown>(response))
}

export async function getReportSnapshotData(
  id: Id,
  companyId: Id
): Promise<ReportSnapshotDataVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ReportSnapshotDataVO>(response)
}

export async function appendReportSnapshotData(
  data: ReportSnapshotDataAppendPayload
): Promise<string[]> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      snapshotBatchId: data.snapshotBatchId.trim(),
      reason: trimToNull(data.reason),
      items: data.items.map((item: ReportSnapshotDataItemPayload) => ({
        companyId: trimToNull(item.companyId),
        dimensionKey: trimToNull(item.dimensionKey),
        dimensionSnapshot: trimToNull(item.dimensionSnapshot),
        metricSnapshot: trimToNull(item.metricSnapshot),
        currencyCode: trimToNull(item.currencyCode),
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
