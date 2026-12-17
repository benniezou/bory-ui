import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  Id,
  StockWarningActionCode,
  StockWarningActionPayload,
  StockWarningQuery,
  StockWarningVO
} from '@/types/gad/purchase/stock-warning'

const BASE_URL = '/gad/supply/stock/warning'

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): Id {
  const value = String(companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，补货预警必须按公司隔离访问')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-sw-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function trimToNull(value?: string | null): string | null {
  const text = (value ?? '').trim()
  return text === '' ? null : text
}

function trimToUndefined(value?: string | null): string | undefined {
  const text = (value ?? '').trim()
  return text === '' ? undefined : text
}

function nullableId(value?: Id | null): string | null {
  const text = String(value ?? '').trim()
  return text === '' ? null : text
}

function buildActionBody(payload?: StockWarningActionPayload): Record<string, unknown> {
  const body: Record<string, unknown> = {}
  if (!payload) return body
  const handlingResult = trimToNull(payload.handlingResult)
  if (handlingResult !== null) body.handlingResult = handlingResult
  const relatedRequestId = nullableId(payload.relatedRequestId)
  if (relatedRequestId !== null) body.relatedRequestId = relatedRequestId
  const reason = trimToNull(payload.reason)
  if (reason !== null) body.reason = reason
  return body
}

export async function listStockWarnings(query: StockWarningQuery): Promise<PageResult<StockWarningVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      status: trimToUndefined(query.status),
      warningType: trimToUndefined(query.warningType),
      warningLevel: trimToUndefined(query.warningLevel),
      itemId: trimToUndefined(query.itemId),
      keyword: trimToUndefined(query.keyword),
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<StockWarningVO>(unwrapResponse<unknown>(response))
}

export async function getStockWarning(id: Id, companyId: Id): Promise<StockWarningVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<StockWarningVO>(response)
}

export async function getStockWarningActions(id: Id, companyId: Id): Promise<StockWarningActionCode[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/actions`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return normalizeRows<unknown>(unwrapResponse<unknown>(response)).filter(
    (item): item is StockWarningActionCode => typeof item === 'string'
  )
}

export async function evaluateStockWarnings(companyId: Id): Promise<number> {
  const response = await request({
    url: `${BASE_URL}/evaluate`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
  const count = Number(unwrapResponse<unknown>(response))
  return Number.isFinite(count) ? count : 0
}

export async function acknowledgeStockWarning(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/acknowledge`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function processStockWarning(
  id: Id,
  companyId: Id,
  payload?: StockWarningActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/process`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: buildActionBody(payload),
    headers: idempotentHeaders()
  })
}

export async function closeStockWarning(
  id: Id,
  companyId: Id,
  payload: StockWarningActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/close`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: buildActionBody(payload),
    headers: idempotentHeaders()
  })
}

export async function ignoreStockWarning(
  id: Id,
  companyId: Id,
  payload: StockWarningActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/ignore`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: buildActionBody(payload),
    headers: idempotentHeaders()
  })
}

export async function reopenStockWarning(
  id: Id,
  companyId: Id,
  payload?: StockWarningActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/reopen`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: buildActionBody(payload),
    headers: idempotentHeaders()
  })
}
