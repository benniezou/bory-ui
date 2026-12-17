import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ReportRunActionPayload,
  ReportRunCreatePayload,
  ReportRunQuery,
  ReportRunVO
} from '@/types/gad/report/run-run'

/** GAD-11 报表运行记录 API（`/gad/report/run`），写接口强制携带 Idempotency-Key。 */

const BASE_URL = '/gad/report/run'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，报表运行记录必须按公司隔离')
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
  return `gad-report-run-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

export async function listReportRuns(query: ReportRunQuery): Promise<PageResult<ReportRunVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      reportId: trimToNull(query.reportId) ?? undefined,
      executedBy: trimToNull(query.executedBy) ?? undefined,
      executionType: trimToNull(query.executionType) ?? undefined,
      executionStatus: trimToNull(query.executionStatus) ?? undefined,
      keyword: trimToNull(query.keyword) ?? undefined
    }
  })
  return normalizePage<ReportRunVO>(unwrapResponse<unknown>(response))
}

export async function getReportRun(id: Id, companyId: Id): Promise<ReportRunVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ReportRunVO>(response)
}

export async function createReportRun(data: ReportRunCreatePayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      companyId: requireCompany(data.companyId),
      reportId: data.reportId.trim(),
      reportVersion: data.reportVersion ?? null,
      datasetId: trimToNull(data.datasetId),
      executionType: data.executionType,
      queryParameters: trimToNull(data.queryParameters),
      dataScopeSnapshot: trimToNull(data.dataScopeSnapshot),
      currencyView: data.currencyView,
      baseCurrencyCode: trimToNull(data.baseCurrencyCode),
      exchangeRateDate: trimToNull(data.exchangeRateDate),
      reason: trimToNull(data.reason)
    },
    headers: idempotentHeaders()
  })
  return unwrapResponse<string>(response)
}

export async function startReportRun(
  id: Id,
  companyId: Id,
  payload?: ReportRunActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/start`,
    method: 'post',
    params: {
      companyId: requireCompany(companyId),
      reason: trimToNull(payload?.reason) ?? undefined
    },
    headers: idempotentHeaders()
  })
}

export async function completeReportRun(
  id: Id,
  companyId: Id,
  payload?: ReportRunActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/complete`,
    method: 'post',
    params: {
      companyId: requireCompany(companyId),
      reason: trimToNull(payload?.reason) ?? undefined
    },
    data: {
      resultCount: payload?.resultCount ?? null,
      executionDurationMs: payload?.executionDurationMs ?? null
    },
    headers: idempotentHeaders()
  })
}

export async function failReportRun(
  id: Id,
  companyId: Id,
  payload: ReportRunActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/fail`,
    method: 'post',
    params: {
      companyId: requireCompany(companyId),
      reason: trimToNull(payload.reason) ?? undefined
    },
    data: { errorMessage: trimToNull(payload.errorMessage) },
    headers: idempotentHeaders()
  })
}

export async function cancelReportRun(
  id: Id,
  companyId: Id,
  payload?: ReportRunActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: {
      companyId: requireCompany(companyId),
      reason: trimToNull(payload?.reason) ?? undefined
    },
    headers: idempotentHeaders()
  })
}
