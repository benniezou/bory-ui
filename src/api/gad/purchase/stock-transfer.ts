import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  Id,
  StockTransferActionCode,
  StockTransferQuery,
  StockTransferReceivePayload,
  StockTransferUpsertPayload,
  StockTransferVO
} from '@/types/gad/purchase/stock-transfer'

const BASE_URL = '/gad/supply/stock/transfer'

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): Id {
  const value = String(companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，库存调拨必须按公司隔离访问')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-st-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function buildUpsertBody(data: StockTransferUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    transferDate: toBodyDateTime(data.transferDate),
    sourceLocationId: String(data.sourceLocationId ?? '').trim(),
    targetLocationId: String(data.targetLocationId ?? '').trim(),
    applicantId: nullableId(data.applicantId),
    transferReason: (data.transferReason ?? '').trim(),
    remark: trimToNull(data.remark),
    lines: (data.lines ?? []).map((line) => ({
      itemId: String(line.itemId ?? '').trim(),
      lotNo: trimToNull(line.lotNo),
      transferQty: (line.transferQty ?? '').trim(),
      remark: trimToNull(line.remark)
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

export async function listStockTransfers(query: StockTransferQuery): Promise<PageResult<StockTransferVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      status: trimToUndefined(query.status),
      sourceLocationId: trimToUndefined(query.sourceLocationId),
      targetLocationId: trimToUndefined(query.targetLocationId),
      applicantId: trimToUndefined(query.applicantId),
      keyword: trimToUndefined(query.keyword),
      beginDate: toQueryDateTime(query.beginDate),
      endDate: toQueryDateTime(query.endDate),
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<StockTransferVO>(unwrapResponse<unknown>(response))
}

export async function getStockTransfer(id: Id, companyId: Id): Promise<StockTransferVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<StockTransferVO>(response)
}

export async function getStockTransferActions(id: Id, companyId: Id): Promise<StockTransferActionCode[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/actions`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return normalizeRows<unknown>(unwrapResponse<unknown>(response)).filter(
    (item): item is StockTransferActionCode => typeof item === 'string'
  )
}

export async function createStockTransfer(data: StockTransferUpsertPayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(data),
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<unknown>(response))
}

export async function updateStockTransfer(id: Id, data: StockTransferUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(data),
    headers: idempotentHeaders()
  })
}

export function submitStockTransfer(id: Id, companyId: Id): Promise<void> {
  return postAction(id, 'submit', { companyId })
}

export function approveStockTransfer(id: Id, companyId: Id, comment?: string): Promise<void> {
  return postAction(id, 'approve', { companyId, comment })
}

export function rejectStockTransfer(id: Id, companyId: Id, reason: string): Promise<void> {
  return postAction(id, 'reject', { companyId, reason })
}

export function shipStockTransfer(id: Id, companyId: Id): Promise<void> {
  return postAction(id, 'ship', { companyId })
}

export async function receiveStockTransfer(
  id: Id,
  companyId: Id,
  data: StockTransferReceivePayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/receive`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: {
      items: (data.items ?? []).map((item) => ({
        lineId: String(item.lineId ?? '').trim(),
        receivedQty: (item.receivedQty ?? '').trim(),
        remark: trimToNull(item.remark)
      }))
    },
    headers: idempotentHeaders()
  })
}

export function cancelStockTransfer(id: Id, companyId: Id, reason: string): Promise<void> {
  return postAction(id, 'cancel', { companyId, reason })
}

export async function removeStockTransfer(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'delete',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}
