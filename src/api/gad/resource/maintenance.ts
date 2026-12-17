import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  ResourceMaintenanceLinePayload,
  ResourceMaintenanceQuery,
  ResourceMaintenanceUpsertPayload,
  ResourceMaintenanceVO
} from '@/types/gad/resource/maintenance'
import type { PageResult } from '@/types/gad/common/api'

const BASE_URL = '/gad/resource/maintenance'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，资源维护必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-res-mnt-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function buildLineBody(line: ResourceMaintenanceLinePayload): Record<string, unknown> {
  return {
    itemCode: line.itemCode.trim(),
    itemName: line.itemName.trim(),
    standardDesc: trimOrNull(line.standardDesc),
    resultDesc: trimOrNull(line.resultDesc),
    resultStatus: line.resultStatus || null,
    costAmount: numOrNull(line.costAmount),
    remark: trimOrNull(line.remark)
  }
}

function buildUpsertBody(
  data: ResourceMaintenanceUpsertPayload,
  includeLines: boolean
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    companyId: requireCompany(data.companyId),
    resourceId: idOrNull(data.resourceId),
    maintenanceType: data.maintenanceType,
    sourceType: data.sourceType,
    planStartAt: dateTimeOrNull(data.planStartAt),
    planEndAt: dateTimeOrNull(data.planEndAt),
    providerId: idOrNull(data.providerId),
    responsibleId: idOrNull(data.responsibleId),
    maintenanceContent: trimOrNull(data.maintenanceContent),
    resultDescription: trimOrNull(data.resultDescription),
    costAmount: numOrNull(data.costAmount),
    currencyCode: trimOrNull(data.currencyCode),
    ruleVersion: numOrNull(data.ruleVersion)
  }
  if (includeLines && data.lines !== undefined) {
    body.lines = data.lines.map(buildLineBody)
  }
  return body
}

export async function listMaintenances(
  query: ResourceMaintenanceQuery
): Promise<PageResult<ResourceMaintenanceVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      resourceId: idOrNull(query.resourceId) ?? undefined,
      status: query.status || undefined,
      maintenanceType: query.maintenanceType || undefined,
      sourceType: query.sourceType || undefined,
      keyword: trimOrNull(query.keyword) ?? undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<ResourceMaintenanceVO>(unwrapResponse<unknown>(response))
}

export async function getMaintenance(id: Id, companyId: Id): Promise<ResourceMaintenanceVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ResourceMaintenanceVO>(response)
}

export async function createMaintenance(data: ResourceMaintenanceUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(data, true),
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | null>(response))
}

export async function updateMaintenance(
  id: Id,
  data: ResourceMaintenanceUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(data, false),
    headers: idempotentHeaders()
  })
}

export async function replaceMaintenanceLines(
  id: Id,
  companyId: Id,
  lines: ResourceMaintenanceLinePayload[]
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/lines`,
    method: 'put',
    params: { companyId: requireCompany(companyId) },
    data: { lines: lines.map(buildLineBody) },
    headers: idempotentHeaders()
  })
}

export async function planMaintenance(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/plan`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function startMaintenance(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/start`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function finishMaintenance(
  id: Id,
  companyId: Id,
  resultDescription: string
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/finish`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { resultDescription: resultDescription.trim() },
    headers: idempotentHeaders()
  })
}

export async function acceptMaintenance(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/accept`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function cancelMaintenance(id: Id, companyId: Id, reason: string): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { reason: reason.trim() },
    headers: idempotentHeaders()
  })
}
