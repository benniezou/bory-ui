import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  ResourceInspectionQuery,
  ResourceInspectionUpsertPayload,
  ResourceInspectionVO
} from '@/types/gad/resource/inspection'
import type { PageResult } from '@/types/gad/common/api'

const BASE_URL = '/gad/resource/inspection'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，资源巡检必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-res-insp-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function buildUpsertBody(data: ResourceInspectionUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    resourceId: idOrNull(data.resourceId),
    inspectionType: data.inspectionType,
    plannedAt: dateTimeOrNull(data.plannedAt),
    inspectedAt: dateTimeOrNull(data.inspectedAt),
    inspectorId: idOrNull(data.inspectorId),
    resultStatus: data.resultStatus,
    findingDescription: trimOrNull(data.findingDescription),
    correctiveAction: trimOrNull(data.correctiveAction),
    nextInspectionAt: dateTimeOrNull(data.nextInspectionAt),
    ruleVersion: numOrNull(data.ruleVersion)
  }
}

export async function listInspections(
  query: ResourceInspectionQuery
): Promise<PageResult<ResourceInspectionVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      resourceId: idOrNull(query.resourceId) ?? undefined,
      status: query.status || undefined,
      inspectionType: query.inspectionType || undefined,
      resultStatus: query.resultStatus || undefined,
      keyword: trimOrNull(query.keyword) ?? undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<ResourceInspectionVO>(unwrapResponse<unknown>(response))
}

export async function getInspection(id: Id, companyId: Id): Promise<ResourceInspectionVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ResourceInspectionVO>(response)
}

export async function createInspection(data: ResourceInspectionUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(data),
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | null>(response))
}

export async function updateInspection(
  id: Id,
  data: ResourceInspectionUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(data),
    headers: idempotentHeaders()
  })
}

export async function cancelInspection(id: Id, companyId: Id, reason?: string): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { reason: trimOrNull(reason) },
    headers: idempotentHeaders()
  })
}
