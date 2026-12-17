import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ReportSnapshotBatchActionPayload,
  ReportSnapshotBatchCreatePayload,
  ReportSnapshotBatchQuery,
  ReportSnapshotBatchVO
} from '@/types/gad/report/snapshot-snapshot-batch'

/** GAD-11 统计快照批次 API（`/gad/report/snapshot-batch`），写接口强制携带 Idempotency-Key。 */

const BASE_URL = '/gad/report/snapshot-batch'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，统计快照批次必须指定公司ID')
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
  return `gad-report-snapshot-batch-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

export async function listReportSnapshotBatches(
  query: ReportSnapshotBatchQuery
): Promise<PageResult<ReportSnapshotBatchVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      snapshotDomain: trimToNull(query.snapshotDomain) ?? undefined,
      snapshotType: trimToNull(query.snapshotType) ?? undefined,
      periodCode: trimToNull(query.periodCode) ?? undefined,
      snapshotStatus: trimToNull(query.snapshotStatus) ?? undefined,
      currencyView: trimToNull(query.currencyView) ?? undefined,
      keyword: trimToNull(query.keyword) ?? undefined
    }
  })
  return normalizePage<ReportSnapshotBatchVO>(unwrapResponse<unknown>(response))
}

export async function getReportSnapshotBatch(
  id: Id,
  companyId: Id
): Promise<ReportSnapshotBatchVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ReportSnapshotBatchVO>(response)
}

export async function createReportSnapshotBatch(
  data: ReportSnapshotBatchCreatePayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      companyId: data.companyId ? requireCompany(data.companyId) : null,
      snapshotDomain: trimToNull(data.snapshotDomain),
      snapshotType: data.snapshotType,
      periodCode: trimToNull(data.periodCode),
      dataCutoffAt: trimToNull(data.dataCutoffAt),
      currencyView: data.currencyView,
      baseCurrencyCode: trimToNull(data.baseCurrencyCode),
      exchangeRateDate: trimToNull(data.exchangeRateDate),
      reason: trimToNull(data.reason)
    },
    headers: idempotentHeaders()
  })
  return unwrapResponse<string>(response)
}

export async function completeReportSnapshotBatch(
  id: Id,
  companyId: Id | null | undefined,
  payload?: ReportSnapshotBatchActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/complete`,
    method: 'post',
    params: {
      companyId: companyId ? requireCompany(companyId) : undefined,
      reason: trimToNull(payload?.reason) ?? undefined
    },
    data: {
      recordCount: payload?.recordCount ?? null
    },
    headers: idempotentHeaders()
  })
}

export async function failReportSnapshotBatch(
  id: Id,
  companyId: Id | null | undefined,
  payload: ReportSnapshotBatchActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/fail`,
    method: 'post',
    params: {
      companyId: companyId ? requireCompany(companyId) : undefined,
      reason: trimToNull(payload.reason) ?? undefined
    },
    data: { errorMessage: trimToNull(payload.errorMessage) },
    headers: idempotentHeaders()
  })
}
