import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ResourceArchiveDetailVO,
  ResourceArchiveQuery,
  ResourceArchiveStatusPayload,
  ResourceArchiveUpsertPayload,
  ResourceArchiveVO,
  ResourceAttributeValuePayload,
  ResourceLocationChangePayload,
  ResourceLocationHistoryVO,
  ResourceOwnershipChangePayload,
  ResourceOwnershipVO,
  ResourceSourcePayload,
  ResourceSourceVO,
  ResourceStatusHistoryVO,
  ResourceVersionVO
} from '@/types/gad/resource/archive'

/**
 * GAD-03 办公资源档案 API（`/gad/resource/archive`）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /、PUT /{id}、POST /{id}/confirm、POST /{id}/status、
 *   GET /{id}/versions、GET /{id}/status-history、GET /{id}/sources、GET /{id}/location-history、
 *   POST /{id}/location、GET /{id}/ownership、POST /{id}/ownership；
 * - 所有写接口声明 Idempotency-Key，每次请求生成新 UUID；
 * - 所有端点均要求公司上下文；资源编码由确认动作自动生成，创建/更新不提交编码。
 */

const BASE_URL = '/gad/resource/archive'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function trimText(value?: string | null): string | null {
  const text = (value ?? '').trim()
  return text === '' ? null : text
}

function trimOptionalNumber(value?: string | number | null): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text === '' ? null : text
}

function requireId(value: Id | null | undefined, label: string): string {
  const text = value === null || value === undefined ? '' : String(value).trim()
  if (text === '') {
    throw new Error(`缺少${label}`)
  }
  return text
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，请先选择公司')
  }
  return value
}

function optionalCompany(companyId?: Id | null): string | undefined {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  return value === '' ? undefined : value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-resource-archive-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function mapAttributeValue(item: ResourceAttributeValuePayload): Record<string, unknown> {
  return {
    fieldCode: (item.fieldCode ?? '').trim(),
    fieldType: trimText(item.fieldType),
    valueText: trimText(item.valueText),
    valueNumber: trimOptionalNumber(item.valueNumber),
    valueDate: trimText(item.valueDate),
    valueDatetime: trimText(item.valueDatetime),
    valueBoolean: item.valueBoolean ?? null,
    valueJson: trimText(item.valueJson),
    definitionSnapshot: trimText(item.definitionSnapshot)
  }
}

function mapSource(item: ResourceSourcePayload): Record<string, unknown> {
  return {
    sourceType: trimText(item.sourceType),
    sourceBusinessId: trimText(item.sourceBusinessId),
    sourceLineId: trimText(item.sourceLineId),
    sourceDocumentNo: trimText(item.sourceDocumentNo),
    supplierId: trimText(item.supplierId),
    sourceSystem: trimText(item.sourceSystem),
    sourceRecordKey: trimText(item.sourceRecordKey),
    originalQty: trimOptionalNumber(item.originalQty),
    acquisitionPrice: trimOptionalNumber(item.acquisitionPrice),
    currencyCode: trimText(item.currencyCode),
    sourceSnapshot: trimText(item.sourceSnapshot)
  }
}

function mapUpsertBody(data: ResourceArchiveUpsertPayload): Record<string, unknown> {
  const attributeValues =
    data.attributeValues === undefined || data.attributeValues === null
      ? undefined
      : data.attributeValues.map((item: ResourceAttributeValuePayload) => mapAttributeValue(item))
  const sources =
    data.sources === undefined || data.sources === null
      ? undefined
      : data.sources.map((item: ResourceSourcePayload) => mapSource(item))
  return {
    companyId: requireCompany(data.companyId),
    categoryId: requireId(data.categoryId, '资源分类ID'),
    resourceName: (data.resourceName ?? '').trim(),
    managementMode: trimText(data.managementMode),
    brand: trimText(data.brand),
    model: trimText(data.model),
    specification: trimText(data.specification),
    serialNo: trimText(data.serialNo),
    assetCardId: trimText(data.assetCardId),
    assetCardNo: trimText(data.assetCardNo),
    acquisitionType: trimText(data.acquisitionType),
    acquisitionDate: trimText(data.acquisitionDate),
    warrantyStart: trimText(data.warrantyStart),
    warrantyEnd: trimText(data.warrantyEnd),
    usefulLifeMonths: data.usefulLifeMonths ?? null,
    quantity: trimOptionalNumber(data.quantity),
    unitCode: trimText(data.unitCode),
    managerDeptId: requireId(data.managerDeptId, '管理部门ID'),
    managerEmployeeId: trimText(data.managerEmployeeId),
    description: trimText(data.description),
    remark: trimText(data.remark),
    attributeValues,
    sources
  }
}

// ---------------------------------------------------------------- 查询

export async function listResourceArchives(
  query: ResourceArchiveQuery
): Promise<PageResult<ResourceArchiveVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      categoryId: trimText(query.categoryId) ?? undefined,
      managementMode: trimText(query.managementMode) ?? undefined,
      status: trimText(query.status) ?? undefined,
      ownershipStatus: trimText(query.ownershipStatus) ?? undefined,
      keyword: trimText(query.keyword) ?? undefined
    }
  })
  return normalizePage<ResourceArchiveVO>(unwrapResponse<unknown>(response))
}

export async function getResourceArchive(id: Id, companyId?: Id | null): Promise<ResourceArchiveDetailVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: optionalCompany(companyId) }
  })
  return unwrapResponse<ResourceArchiveDetailVO>(response)
}

export async function listResourceArchiveVersions(
  id: Id,
  companyId?: Id | null
): Promise<ResourceVersionVO[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/versions`,
    method: 'get',
    params: { companyId: optionalCompany(companyId) }
  })
  return normalizeRows<ResourceVersionVO>(unwrapResponse<unknown>(response))
}

export async function listResourceArchiveStatusHistory(
  id: Id,
  companyId?: Id | null
): Promise<ResourceStatusHistoryVO[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/status-history`,
    method: 'get',
    params: { companyId: optionalCompany(companyId) }
  })
  return normalizeRows<ResourceStatusHistoryVO>(unwrapResponse<unknown>(response))
}

export async function listResourceArchiveSources(
  id: Id,
  companyId?: Id | null
): Promise<ResourceSourceVO[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/sources`,
    method: 'get',
    params: { companyId: optionalCompany(companyId) }
  })
  return normalizeRows<ResourceSourceVO>(unwrapResponse<unknown>(response))
}

export async function listResourceArchiveLocationHistory(
  id: Id,
  companyId?: Id | null
): Promise<ResourceLocationHistoryVO[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/location-history`,
    method: 'get',
    params: { companyId: optionalCompany(companyId) }
  })
  return normalizeRows<ResourceLocationHistoryVO>(unwrapResponse<unknown>(response))
}

export async function listResourceArchiveOwnerships(
  id: Id,
  companyId?: Id | null
): Promise<ResourceOwnershipVO[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/ownership`,
    method: 'get',
    params: { companyId: optionalCompany(companyId) }
  })
  return normalizeRows<ResourceOwnershipVO>(unwrapResponse<unknown>(response))
}

// ---------------------------------------------------------------- 维护

export async function createResourceArchive(data: ResourceArchiveUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: mapUpsertBody(data),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateResourceArchive(
  id: Id,
  data: ResourceArchiveUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: mapUpsertBody(data),
    headers: idempotentHeaders()
  })
}

export async function confirmResourceArchive(id: Id, companyId?: Id | null): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function changeResourceArchiveStatus(
  id: Id,
  data: ResourceArchiveStatusPayload,
  companyId?: Id | null
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/status`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: {
      targetStatus: data.targetStatus,
      changeReason: (data.changeReason ?? '').trim()
    },
    headers: idempotentHeaders()
  })
}

export async function changeResourceArchiveLocation(
  id: Id,
  data: ResourceLocationChangePayload,
  companyId?: Id | null
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/location`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: {
      locationRole: trimText(data.locationRole),
      afterLocationId: requireId(data.afterLocationId, '变更后地点ID'),
      changeReason: (data.changeReason ?? '').trim(),
      confirmerId: trimText(data.confirmerId),
      effectiveAt: trimText(data.effectiveAt)
    },
    headers: idempotentHeaders()
  })
}

export async function changeResourceArchiveOwnership(
  id: Id,
  data: ResourceOwnershipChangePayload,
  companyId?: Id | null
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/ownership`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: {
      relationType: trimText(data.relationType),
      ownerType: trimText(data.ownerType),
      ownerId: trimText(data.ownerId),
      deptId: trimText(data.deptId),
      employeeId: trimText(data.employeeId),
      locationId: trimText(data.locationId),
      validFrom: trimText(data.validFrom),
      changeReason: (data.changeReason ?? '').trim(),
      sourceType: trimText(data.sourceType),
      sourceId: trimText(data.sourceId)
    },
    headers: idempotentHeaders()
  })
}
