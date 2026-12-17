import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  ResourceExportTaskCompletePayload,
  ResourceExportTaskCreatePayload,
  ResourceExportTaskFailPayload,
  ResourceExportTaskQuery,
  ResourceExportTaskVO
} from '@/types/gad/resource/export-task'
import type { PageResult } from '@/types/gad/common/api'

const BASE_URL = '/gad/resource/export-task'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，导出任务必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-res-exp-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function dateTimeValue(value?: string | null): string | null {
  const text = trimOrNull(value)
  if (text === null) return null
  return text.replace('T', ' ').replace(/(\+|Z).*$/, '').slice(0, 19)
}

export async function listExportTasks(
  query: ResourceExportTaskQuery
): Promise<PageResult<ResourceExportTaskVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      exportType: query.exportType || undefined,
      status: query.status || undefined,
      keyword: trimOrNull(query.keyword) ?? undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<ResourceExportTaskVO>(unwrapResponse<unknown>(response))
}

export async function getExportTask(id: Id, companyId: Id): Promise<ResourceExportTaskVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ResourceExportTaskVO>(response)
}

export async function createExportTask(data: ResourceExportTaskCreatePayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      companyId: requireCompany(data.companyId),
      exportType: data.exportType,
      querySnapshot: data.querySnapshot.trim(),
      fieldConfig: data.fieldConfig.trim(),
      permissionSnapshot: data.permissionSnapshot.trim(),
      maskConfig: trimOrNull(data.maskConfig)
    },
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | null>(response))
}

export async function completeExportTask(
  id: Id,
  companyId: Id,
  data: ResourceExportTaskCompletePayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/complete`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: {
      totalRows: numOrNull(data.totalRows),
      fileRelationId: idOrNull(data.fileRelationId),
      expireAt: dateTimeValue(data.expireAt)
    },
    headers: idempotentHeaders()
  })
}

export async function failExportTask(
  id: Id,
  companyId: Id,
  data: ResourceExportTaskFailPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/fail`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { errorMessage: data.errorMessage.trim() },
    headers: idempotentHeaders()
  })
}

export async function expireExportTask(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/expire`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}
