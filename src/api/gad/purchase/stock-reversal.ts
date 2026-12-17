import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  Id,
  StockReversalActionCode,
  StockReversalQuery,
  StockReversalUpsertPayload,
  StockReversalVO
} from '@/types/gad/purchase/stock-reversal'

const BASE_URL = '/gad/supply/stock/reversal'

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): Id {
  const value = String(companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，业务冲销必须按公司隔离访问')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-sr-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

async function postAction(
  id: Id,
  action: string,
  params: { companyId: Id; comment?: string; reason?: string }
): Promise<void> {
  const query: Record<string, string> = { companyId: requireCompany(params.companyId) }
  const comment = trimToUndefined(params.comment)
  if (comment !== undefined) query.comment = comment
  const reason = trimToUndefined(params.reason)
  if (reason !== undefined) query.reason = reason
  await request({
    url: `${BASE_URL}/${idPath(id)}/${action}`,
    method: 'post',
    params: query,
    headers: idempotentHeaders()
  })
}

export async function listStockReversals(query: StockReversalQuery): Promise<PageResult<StockReversalVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      status: trimToUndefined(query.status),
      originalType: trimToUndefined(query.originalType),
      keyword: trimToUndefined(query.keyword),
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<StockReversalVO>(unwrapResponse<unknown>(response))
}

export async function getStockReversal(id: Id, companyId: Id): Promise<StockReversalVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<StockReversalVO>(response)
}

export async function getStockReversalActions(id: Id, companyId: Id): Promise<StockReversalActionCode[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/actions`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return normalizeRows<unknown>(unwrapResponse<unknown>(response)).filter(
    (item): item is StockReversalActionCode => typeof item === 'string'
  )
}

export async function createStockReversal(data: StockReversalUpsertPayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      companyId: requireCompany(data.companyId),
      originalTransactionId: String(data.originalTransactionId ?? '').trim(),
      reversalQty: trimToNull(data.reversalQty),
      reversalReason: (data.reversalReason ?? '').trim()
    },
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<unknown>(response))
}

export function submitStockReversal(id: Id, companyId: Id): Promise<void> {
  return postAction(id, 'submit', { companyId })
}

export function approveStockReversal(id: Id, companyId: Id, comment?: string): Promise<void> {
  return postAction(id, 'approve', { companyId, comment })
}

export function rejectStockReversal(id: Id, companyId: Id, reason: string): Promise<void> {
  return postAction(id, 'reject', { companyId, reason })
}

export function postStockReversal(id: Id, companyId: Id): Promise<void> {
  return postAction(id, 'post', { companyId })
}

export function cancelStockReversal(id: Id, companyId: Id, reason: string): Promise<void> {
  return postAction(id, 'cancel', { companyId, reason })
}
