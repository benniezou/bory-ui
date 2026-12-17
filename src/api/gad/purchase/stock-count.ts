import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  Id,
  StockCountActionCode,
  StockCountEntryPayload,
  StockCountQuery,
  StockCountRecountPayload,
  StockCountUpsertPayload,
  StockCountVO
} from '@/types/gad/purchase/stock-count'

const BASE_URL = '/gad/supply/stock/count'

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): Id {
  const value = String(companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，库存盘点必须按公司隔离访问')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-sc-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function toQueryDateTime(value?: string | null): string | undefined {
  const text = (value ?? '').trim()
  if (text === '') return undefined
  return text.replace(' ', 'T')
}

function toBodyDateTime(value?: string | null): string | null {
  const text = (value ?? '').trim()
  return text === '' ? null : text.replace('T', ' ').slice(0, 19)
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

function buildUpsertBody(data: StockCountUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    countType: (data.countType ?? '').trim(),
    countScope: (data.countScope ?? '').trim(),
    locationId: nullableId(data.locationId),
    categoryId: nullableId(data.categoryId),
    plannedAt: toBodyDateTime(data.plannedAt),
    freezeStock: data.freezeStock,
    ownerId: nullableId(data.ownerId),
    remark: trimToNull(data.remark)
  }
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

export async function listStockCounts(query: StockCountQuery): Promise<PageResult<StockCountVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      status: trimToUndefined(query.status),
      countType: trimToUndefined(query.countType),
      countScope: trimToUndefined(query.countScope),
      locationId: trimToUndefined(query.locationId),
      ownerId: trimToUndefined(query.ownerId),
      keyword: trimToUndefined(query.keyword),
      beginDate: toQueryDateTime(query.beginDate),
      endDate: toQueryDateTime(query.endDate),
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<StockCountVO>(unwrapResponse<unknown>(response))
}

export async function getStockCount(id: Id, companyId: Id): Promise<StockCountVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<StockCountVO>(response)
}

export async function getStockCountActions(id: Id, companyId: Id): Promise<StockCountActionCode[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/actions`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return normalizeRows<unknown>(unwrapResponse<unknown>(response)).filter(
    (item): item is StockCountActionCode => typeof item === 'string'
  )
}

export async function createStockCount(data: StockCountUpsertPayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(data),
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<unknown>(response))
}

export async function updateStockCount(id: Id, data: StockCountUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(data),
    headers: idempotentHeaders()
  })
}

export async function releaseStockCount(id: Id, companyId: Id, itemIds?: Id[]): Promise<void> {
  const ids = (itemIds ?? []).map((itemId) => String(itemId).trim()).filter((itemId) => itemId !== '')
  await request({
    url: `${BASE_URL}/${idPath(id)}/release`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: ids.length > 0 ? { itemIds: ids } : {},
    headers: idempotentHeaders()
  })
}

export function startStockCount(id: Id, companyId: Id): Promise<void> {
  return postAction(id, 'start', { companyId })
}

export async function removeStockCount(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'delete',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function entryStockCount(id: Id, companyId: Id, data: StockCountEntryPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/entry`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: {
      items: (data.items ?? []).map((item) => ({
        lineId: String(item.lineId ?? '').trim(),
        countedQty: (item.countedQty ?? '').trim(),
        differenceReason: trimToNull(item.differenceReason)
      }))
    },
    headers: idempotentHeaders()
  })
}

export async function recountStockCount(id: Id, companyId: Id, data: StockCountRecountPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/recount`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: {
      items: (data.items ?? []).map((item) => ({
        lineId: String(item.lineId ?? '').trim(),
        recountQty: (item.recountQty ?? '').trim(),
        differenceReason: trimToNull(item.differenceReason)
      }))
    },
    headers: idempotentHeaders()
  })
}

export function submitStockCount(id: Id, companyId: Id): Promise<void> {
  return postAction(id, 'submit', { companyId })
}

export function approveStockCount(id: Id, companyId: Id, comment?: string): Promise<void> {
  return postAction(id, 'approve', { companyId, comment })
}

export function rejectStockCount(id: Id, companyId: Id, reason: string): Promise<void> {
  return postAction(id, 'reject', { companyId, reason })
}

export function postStockCount(id: Id, companyId: Id): Promise<void> {
  return postAction(id, 'post', { companyId })
}

export function cancelStockCount(id: Id, companyId: Id, reason: string): Promise<void> {
  return postAction(id, 'cancel', { companyId, reason })
}
