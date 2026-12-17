import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  Id,
  StockFreezeActionCode,
  StockFreezeQuery,
  StockFreezeUpsertPayload,
  StockFreezeVO
} from '@/types/gad/purchase/stock-freeze'

const BASE_URL = '/gad/supply/stock/freeze'

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): Id {
  const value = String(companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，库存冻结必须按公司隔离访问')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-sf-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function toQueryDateTime(value?: string | null): string | undefined {
  const text = (value ?? '').trim()
  if (text === '') return undefined
  return text.replace(' ', 'T')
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

function toId(value: unknown): Id {
  return value === null || value === undefined ? '' : String(value)
}

async function postAction(
  id: Id,
  action: string,
  params: { companyId: Id; reason: string }
): Promise<void> {
  const query: Record<string, string> = { companyId: requireCompany(params.companyId) }
  const reason = trimToUndefined(params.reason)
  if (reason !== undefined) query.reason = reason
  await request({
    url: `${BASE_URL}/${idPath(id)}/${action}`,
    method: 'post',
    params: query,
    headers: idempotentHeaders()
  })
}

export async function listStockFreezes(query: StockFreezeQuery): Promise<PageResult<StockFreezeVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      status: trimToUndefined(query.status),
      sourceType: trimToUndefined(query.sourceType),
      itemId: trimToUndefined(query.itemId),
      locationId: trimToUndefined(query.locationId),
      keyword: trimToUndefined(query.keyword),
      beginDate: toQueryDateTime(query.beginDate),
      endDate: toQueryDateTime(query.endDate),
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<StockFreezeVO>(unwrapResponse<unknown>(response))
}

export async function getStockFreeze(id: Id, companyId: Id): Promise<StockFreezeVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<StockFreezeVO>(response)
}

export async function getStockFreezeActions(id: Id, companyId: Id): Promise<StockFreezeActionCode[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/actions`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return normalizeRows<unknown>(unwrapResponse<unknown>(response)).filter(
    (item): item is StockFreezeActionCode => typeof item === 'string'
  )
}

export async function createStockFreeze(data: StockFreezeUpsertPayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      companyId: requireCompany(data.companyId),
      itemId: String(data.itemId ?? '').trim(),
      locationId: String(data.locationId ?? '').trim(),
      lotNo: trimToNull(data.lotNo),
      freezeQty: (data.freezeQty ?? '').trim(),
      sourceType: (data.sourceType ?? '').trim(),
      sourceBusinessId: nullableId(data.sourceBusinessId),
      freezeReason: (data.freezeReason ?? '').trim()
    },
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<unknown>(response))
}

export function releaseStockFreeze(id: Id, companyId: Id, reason: string): Promise<void> {
  return postAction(id, 'release', { companyId, reason })
}

export function cancelStockFreeze(id: Id, companyId: Id, reason: string): Promise<void> {
  return postAction(id, 'cancel', { companyId, reason })
}
