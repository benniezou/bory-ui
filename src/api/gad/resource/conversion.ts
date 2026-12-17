import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type {
  ResourceConversionLinePayload,
  ResourceConversionQuery,
  ResourceConversionReviewPayload,
  ResourceConversionUpsertPayload,
  ResourceConversionVO
} from '@/types/gad/resource/conversion'
import type { PageResult } from '@/types/gad/common/api'

const BASE_URL = '/gad/resource/conversion'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，资源转换必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-res-conv-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function toId(value: Id | null | undefined): string {
  return value === null || value === undefined ? '' : String(value)
}

function trimOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function idOrNull(value?: Id | null): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text === '' ? null : text
}

function numOrNull(value?: number | null): number | null {
  return value === null || value === undefined || Number.isNaN(value) ? null : value
}

function buildLineBody(line: ResourceConversionLinePayload): Record<string, unknown> {
  return {
    lineNo: line.lineNo,
    sourceResourceId: idOrNull(line.sourceResourceId),
    convertedQty: numOrNull(line.convertedQty)
  }
}

function buildUpsertBody(data: ResourceConversionUpsertPayload): Record<string, unknown> {
  const body: Record<string, unknown> = {
    companyId: requireCompany(data.companyId),
    sourceResourceId: idOrNull(data.sourceResourceId),
    sourceMode: data.sourceMode,
    targetMode: data.targetMode,
    sourceQty: numOrNull(data.sourceQty),
    targetQty: numOrNull(data.targetQty),
    conversionReason: data.conversionReason.trim()
  }
  if (data.lines !== undefined) {
    body.lines = data.lines.map(buildLineBody)
  }
  return body
}

export async function listConversions(
  query: ResourceConversionQuery
): Promise<PageResult<ResourceConversionVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      sourceResourceId: idOrNull(query.sourceResourceId) ?? undefined,
      status: query.status || undefined,
      keyword: trimOrNull(query.keyword) ?? undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<ResourceConversionVO>(unwrapResponse<unknown>(response))
}

export async function getConversion(id: Id, companyId: Id): Promise<ResourceConversionVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ResourceConversionVO>(response)
}

export async function createConversion(data: ResourceConversionUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(data),
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | null>(response))
}

export async function updateConversion(
  id: Id,
  data: ResourceConversionUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(data),
    headers: idempotentHeaders()
  })
}

export async function submitConversion(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/submit`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function reviewConversion(
  id: Id,
  companyId: Id,
  data: ResourceConversionReviewPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/review`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: {
      approved: data.approved,
      reviewOpinion: trimOrNull(data.reviewOpinion)
    },
    headers: idempotentHeaders()
  })
}

export async function completeConversion(id: Id, companyId: Id): Promise<string[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/complete`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
  return normalizeRows<string>(unwrapResponse<unknown>(response))
}

export async function cancelConversion(id: Id, companyId: Id, reason: string): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { reason: reason.trim() },
    headers: idempotentHeaders()
  })
}
