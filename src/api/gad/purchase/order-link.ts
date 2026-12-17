import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  Id,
  PurchaseOrderLinkQuery,
  PurchaseOrderLinkUpsertPayload,
  PurchaseOrderLinkVO
} from '@/types/gad/purchase/order-link'

const BASE_URL = '/gad/supply/order-link'

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): Id {
  const value = String(companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，采购订单关联必须按公司隔离访问')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-ol-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function toId(value: unknown): Id {
  return value === null || value === undefined ? '' : String(value)
}

export async function listOrderLinks(query: PurchaseOrderLinkQuery): Promise<PageResult<PurchaseOrderLinkVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      requestId: trimToUndefined(query.requestId),
      purchaseOrderId: trimToUndefined(query.purchaseOrderId),
      keyword: trimToUndefined(query.keyword),
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<PurchaseOrderLinkVO>(unwrapResponse<unknown>(response))
}

export async function getOrderLink(id: Id, companyId: Id): Promise<PurchaseOrderLinkVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<PurchaseOrderLinkVO>(response)
}

export async function createOrderLink(data: PurchaseOrderLinkUpsertPayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      companyId: requireCompany(data.companyId),
      requestId: String(data.requestId ?? '').trim(),
      requestLineId: String(data.requestLineId ?? '').trim(),
      purchaseOrderId: String(data.purchaseOrderId ?? '').trim(),
      purchaseOrderNo: trimToNull(data.purchaseOrderNo),
      purchaseOrderLineId: nullableId(data.purchaseOrderLineId),
      supplierId: nullableId(data.supplierId),
      orderedQty: (data.orderedQty ?? '').trim(),
      orderStatus: trimToNull(data.orderStatus),
      sourceEventId: trimToNull(data.sourceEventId)
    },
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<unknown>(response))
}

export async function removeOrderLink(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'delete',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}
