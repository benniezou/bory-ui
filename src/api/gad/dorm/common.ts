import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type { DormResourceConfig } from '@/types/gad/dorm/resource'

export type DormId = string | number
export type DormRow = Record<string, unknown>

export interface DormListQuery {
  companyId: DormId
  pageNum?: number
  pageSize?: number
  params?: Record<string, unknown>
  query?: Record<string, unknown>
}

function idPath(id: DormId): string {
  return encodeURIComponent(String(id))
}

function companyParam(companyId: DormId): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司信息，宿舍业务必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-dorm-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function writeHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function compactParams(input: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  Object.keys(input).forEach((key) => {
    const value = input[key]
    if (value === undefined || value === null) return
    if (typeof value === 'string' && value.trim() === '') return
    result[key] = typeof value === 'string' ? value.trim() : value
  })
  return result
}

function compactBody(input: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  Object.keys(input).forEach((key) => {
    const value = input[key]
    if (value === undefined) return
    if (typeof value === 'string') {
      const trimmed = value.trim()
      if (trimmed === '') return
      result[key] = trimmed
      return
    }
    result[key] = value
  })
  return result
}

export async function listDormRows(
  resource: DormResourceConfig,
  query: DormListQuery
): Promise<PageResult<DormRow>> {
  const companyId = companyParam(query.companyId)
  const params = compactParams({
    ...(query.params ?? {}),
    ...(query.query ?? {}),
    companyId,
    pageNum: query.pageNum ?? 1,
    pageSize: query.pageSize ?? 10
  })
  const response = await request({
    url: `${resource.baseUrl}/list`,
    method: 'get',
    params
  })
  return normalizePage<DormRow>(unwrapResponse<unknown>(response))
}

export async function listDormOptions(
  baseUrl: string,
  companyId: DormId,
  pageSize = 500
): Promise<DormRow[]> {
  const response = await request({
    url: `${baseUrl}/list`,
    method: 'get',
    params: { companyId: companyParam(companyId), pageNum: 1, pageSize }
  })
  return normalizeRows<DormRow>(unwrapResponse<unknown>(response))
}

export async function getDormRow(
  resource: DormResourceConfig,
  id: DormId,
  companyId: DormId
): Promise<DormRow> {
  const response = await request({
    url: `${resource.baseUrl}/${idPath(id)}`,
    method: 'get',
    params: { companyId: companyParam(companyId) }
  })
  return (unwrapResponse<DormRow | null>(response) ?? {}) as DormRow
}

export async function createDormRow(
  resource: DormResourceConfig,
  companyId: DormId,
  data: Record<string, unknown>
): Promise<string> {
  const response = await request({
    url: resource.baseUrl,
    method: 'post',
    data: compactBody({ ...data, companyId: companyParam(companyId) }),
    headers: writeHeaders()
  })
  const result = unwrapResponse<DormId | null>(response)
  return result === null || result === undefined ? '' : String(result)
}

export async function updateDormRow(
  resource: DormResourceConfig,
  id: DormId,
  companyId: DormId,
  data: Record<string, unknown>
): Promise<void> {
  await request({
    url: `${resource.baseUrl}/${idPath(id)}`,
    method: 'put',
    data: compactBody({ ...data, companyId: companyParam(companyId) }),
    headers: writeHeaders()
  })
}

export async function deleteDormRow(
  resource: DormResourceConfig,
  id: DormId,
  companyId: DormId
): Promise<void> {
  await request({
    url: `${resource.baseUrl}/${idPath(id)}`,
    method: 'delete',
    params: { companyId: companyParam(companyId) },
    headers: writeHeaders()
  })
}

export interface DormActionRequest {
  path: string
  method?: 'post' | 'put' | 'get'
  companyId: DormId
  rowId?: DormId
  payload?: Record<string, unknown>
  queryParams?: Record<string, unknown>
}

export async function invokeDormAction(req: DormActionRequest): Promise<unknown> {
  const companyId = companyParam(req.companyId)
  const path = req.path.replace('{id}', req.rowId === undefined ? '' : idPath(req.rowId))
  const method = req.method ?? 'post'
  const body = compactBody({ ...(req.payload ?? {}), companyId })
  const query = compactParams({ ...(req.queryParams ?? {}), companyId })

  if (method === 'get') {
    const response = await request({
      url: path,
      method: 'get',
      params: { ...query, ...body }
    })
    return unwrapResponse<unknown>(response)
  }

  const response = await request({
    url: path,
    method,
    params: { companyId },
    data: body,
    headers: writeHeaders()
  })
  return unwrapResponse<unknown>(response)
}

export async function upsertDormStatus(
  resource: DormResourceConfig,
  id: DormId,
  companyId: DormId,
  targetStatus: string,
  reason?: string
): Promise<void> {
  await request({
    url: `${resource.baseUrl}/${idPath(id)}/status`,
    method: 'post',
    params: { companyId: companyParam(companyId) },
    data: compactBody({ companyId: companyParam(companyId), targetStatus, status: targetStatus, reason }),
    headers: writeHeaders()
  })
}

export async function replaceDormChildren(
  resource: DormResourceConfig,
  parentId: DormId,
  companyId: DormId,
  parentField: string,
  items: Array<Record<string, unknown>>,
  reason?: string
): Promise<void> {
  if (!resource.replace) return
  const base = resource.replace.path.startsWith('/') ? resource.replace.path : `${resource.baseUrl}/replace`
  await request({
    url: base,
    method: 'post',
    params: { companyId: companyParam(companyId) },
    data: compactBody({
      companyId: companyParam(companyId),
      [parentField]: parentId,
      items,
      reason
    }),
    headers: writeHeaders()
  })
}
