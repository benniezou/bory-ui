import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  ResourceHandoverLinePayload,
  ResourceHandoverQuery,
  ResourceHandoverUpsertPayload,
  ResourceHandoverVO
} from '@/types/gad/resource/handover'
import type { PageResult } from '@/types/gad/common/api'

const BASE_URL = '/gad/resource/handover'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，资源交接必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-res-ho-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function dateTimeOrNull(value?: string | null): string | null {
  const text = trimOrNull(value)
  if (text === null) return null
  return text.replace('T', ' ').replace(/(\+|Z).*$/, '').slice(0, 19)
}

function buildLineBody(line: ResourceHandoverLinePayload): Record<string, unknown> {
  return {
    resourceId: idOrNull(line.resourceId),
    allocationId: idOrNull(line.allocationId),
    handoverQty: numOrNull(line.handoverQty),
    conditionNote: trimOrNull(line.conditionNote)
  }
}

function buildUpsertBody(data: ResourceHandoverUpsertPayload): Record<string, unknown> {
  const body: Record<string, unknown> = {
    companyId: requireCompany(data.companyId),
    handoverType: data.handoverType,
    handoverDate: dateTimeOrNull(data.handoverDate),
    fromEmployeeId: idOrNull(data.fromEmployeeId),
    toEmployeeId: idOrNull(data.toEmployeeId),
    fromDeptId: idOrNull(data.fromDeptId),
    toDeptId: idOrNull(data.toDeptId),
    reason: data.reason.trim(),
    remark: trimOrNull(data.remark)
  }
  if (data.lines !== undefined) {
    body.lines = data.lines.map(buildLineBody)
  }
  return body
}

export async function listHandovers(
  query: ResourceHandoverQuery
): Promise<PageResult<ResourceHandoverVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      handoverType: query.handoverType || undefined,
      status: query.status || undefined,
      keyword: trimOrNull(query.keyword) ?? undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<ResourceHandoverVO>(unwrapResponse<unknown>(response))
}

export async function getHandover(id: Id, companyId: Id): Promise<ResourceHandoverVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ResourceHandoverVO>(response)
}

export async function createHandover(data: ResourceHandoverUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(data),
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | null>(response))
}

export async function updateHandover(id: Id, data: ResourceHandoverUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(data),
    headers: idempotentHeaders()
  })
}

export async function submitHandover(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/submit`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function confirmHandover(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function rejectHandover(id: Id, companyId: Id, reason: string): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/reject`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { reason: reason.trim() },
    headers: idempotentHeaders()
  })
}

export async function cancelHandover(id: Id, companyId: Id, reason: string): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { reason: reason.trim() },
    headers: idempotentHeaders()
  })
}
