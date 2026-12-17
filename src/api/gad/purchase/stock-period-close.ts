import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  Id,
  StockPeriodCloseActionCode,
  StockPeriodCloseGeneratePayload,
  StockPeriodCloseQuery,
  StockPeriodCloseReopenPayload,
  StockPeriodCloseVO
} from '@/types/gad/purchase/stock-period-close'

const BASE_URL = '/gad/supply/stock/period-close'

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): Id {
  const value = String(companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，库存月结必须按公司隔离访问')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-sp-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function toId(value: unknown): Id {
  return value === null || value === undefined ? '' : String(value)
}

export async function listStockPeriodCloses(
  query: StockPeriodCloseQuery
): Promise<PageResult<StockPeriodCloseVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      periodCode: trimToUndefined(query.periodCode),
      status: trimToUndefined(query.status),
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<StockPeriodCloseVO>(unwrapResponse<unknown>(response))
}

export async function getStockPeriodClose(id: Id, companyId: Id): Promise<StockPeriodCloseVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<StockPeriodCloseVO>(response)
}

export async function getStockPeriodCloseActions(id: Id, companyId: Id): Promise<StockPeriodCloseActionCode[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/actions`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return normalizeRows<unknown>(unwrapResponse<unknown>(response)).filter(
    (item): item is StockPeriodCloseActionCode => typeof item === 'string'
  )
}

export async function generateStockPeriodClose(data: StockPeriodCloseGeneratePayload): Promise<Id> {
  const response = await request({
    url: `${BASE_URL}/generate`,
    method: 'post',
    data: {
      companyId: requireCompany(data.companyId),
      periodCode: (data.periodCode ?? '').trim(),
      remark: trimToNull(data.remark)
    },
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<unknown>(response))
}

export async function checkStockPeriodClose(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/check`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function closeStockPeriodClose(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/close`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function reopenStockPeriodClose(
  id: Id,
  companyId: Id,
  data: StockPeriodCloseReopenPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/reopen`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { reason: (data.reason ?? '').trim() },
    headers: idempotentHeaders()
  })
}
