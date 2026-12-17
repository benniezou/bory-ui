import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  ResourceExceptionQuery,
  ResourceExceptionUpsertPayload,
  ResourceExceptionVO
} from '@/types/gad/resource/exception'
import type { PageResult } from '@/types/gad/common/api'

const BASE_URL = '/gad/resource/exception'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，资源异常必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-res-exc-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function dateTimeOrNull(value?: string | null): string | null {
  const text = trimOrNull(value)
  if (text === null) return null
  return text.replace('T', ' ').replace(/(\+|Z).*$/, '').slice(0, 19)
}

function buildUpsertBody(data: ResourceExceptionUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    resourceId: idOrNull(data.resourceId),
    exceptionType: data.exceptionType,
    severity: data.severity || null,
    description: data.description.trim(),
    occurredAt: dateTimeOrNull(data.occurredAt)
  }
}

export async function listExceptions(
  query: ResourceExceptionQuery
): Promise<PageResult<ResourceExceptionVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      resourceId: idOrNull(query.resourceId) ?? undefined,
      status: query.status || undefined,
      exceptionType: query.exceptionType || undefined,
      severity: query.severity || undefined,
      keyword: trimOrNull(query.keyword) ?? undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<ResourceExceptionVO>(unwrapResponse<unknown>(response))
}

export async function getException(id: Id, companyId: Id): Promise<ResourceExceptionVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ResourceExceptionVO>(response)
}

export async function createException(data: ResourceExceptionUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(data),
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | null>(response))
}

export async function updateException(
  id: Id,
  data: ResourceExceptionUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(data),
    headers: idempotentHeaders()
  })
}

export async function assignException(id: Id, companyId: Id, assignedTo: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/assign`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { assignedTo: idOrNull(assignedTo) },
    headers: idempotentHeaders()
  })
}

export async function processException(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/process`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function resolveException(id: Id, companyId: Id, resolution: string): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/resolve`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { resolution: resolution.trim() },
    headers: idempotentHeaders()
  })
}

export async function verifyException(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/verify`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}
