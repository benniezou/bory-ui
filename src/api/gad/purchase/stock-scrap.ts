import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  Id,
  StockScrapActionCode,
  StockScrapQuery,
  StockScrapUpsertPayload,
  StockScrapVO
} from '@/types/gad/purchase/stock-scrap'

const BASE_URL = '/gad/supply/stock/scrap'

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): Id {
  const value = String(companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，库存报废必须按公司隔离访问')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-ss-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function buildUpsertBody(data: StockScrapUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    scrapDate: toBodyDateTime(data.scrapDate),
    applicantId: nullableId(data.applicantId),
    scrapReason: (data.scrapReason ?? '').trim(),
    disposalMethod: (data.disposalMethod ?? '').trim(),
    remark: trimToNull(data.remark),
    lines: (data.lines ?? []).map((line) => ({
      itemId: String(line.itemId ?? '').trim(),
      locationId: String(line.locationId ?? '').trim(),
      lotNo: trimToNull(line.lotNo),
      scrapQty: (line.scrapQty ?? '').trim(),
      reasonDetail: trimToNull(line.reasonDetail)
    }))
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

export async function listStockScraps(query: StockScrapQuery): Promise<PageResult<StockScrapVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      status: trimToUndefined(query.status),
      applicantId: trimToUndefined(query.applicantId),
      keyword: trimToUndefined(query.keyword),
      beginDate: toQueryDateTime(query.beginDate),
      endDate: toQueryDateTime(query.endDate),
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<StockScrapVO>(unwrapResponse<unknown>(response))
}

export async function getStockScrap(id: Id, companyId: Id): Promise<StockScrapVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<StockScrapVO>(response)
}

export async function getStockScrapActions(id: Id, companyId: Id): Promise<StockScrapActionCode[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/actions`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return normalizeRows<unknown>(unwrapResponse<unknown>(response)).filter(
    (item): item is StockScrapActionCode => typeof item === 'string'
  )
}

export async function createStockScrap(data: StockScrapUpsertPayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(data),
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<unknown>(response))
}

export async function updateStockScrap(id: Id, data: StockScrapUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(data),
    headers: idempotentHeaders()
  })
}

export function submitStockScrap(id: Id, companyId: Id): Promise<void> {
  return postAction(id, 'submit', { companyId })
}

export function approveStockScrap(id: Id, companyId: Id, comment?: string): Promise<void> {
  return postAction(id, 'approve', { companyId, comment })
}

export function rejectStockScrap(id: Id, companyId: Id, reason: string): Promise<void> {
  return postAction(id, 'reject', { companyId, reason })
}

export function disposeStockScrap(id: Id, companyId: Id): Promise<void> {
  return postAction(id, 'dispose', { companyId })
}

export function cancelStockScrap(id: Id, companyId: Id, reason: string): Promise<void> {
  return postAction(id, 'cancel', { companyId, reason })
}

export async function removeStockScrap(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'delete',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}
