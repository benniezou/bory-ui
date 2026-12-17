import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ServiceCatalogActionPayload,
  ServiceItemQuery,
  ServiceItemRequirementPayload,
  ServiceItemRequirementVO,
  ServiceItemUpsertPayload,
  ServiceItemVO
} from '@/types/gad/affair/service-item'

/**
 * GAD-09 行政事务 - 行政服务项目 API（`/gad/affair/service-item`）。
 *
 * - 列表 / 详情 / 办理要求按公司隔离；
 * - `PUT /{id}/requirements` 整体替换办理要求，请求体为裸 JSON 数组；
 * - 所有写接口强制校验 Idempotency-Key，每次调用生成新 UUID。
 */

const BASE_URL = '/gad/affair/service-item'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，行政服务项目必须按公司隔离')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-af-si-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function trimToNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function upsertBody(data: ServiceItemUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    serviceCode: data.serviceCode.trim(),
    serviceName: data.serviceName.trim(),
    categoryId: data.categoryId.trim(),
    serviceDescription: trimToNull(data.serviceDescription),
    serviceChannel: trimToNull(data.serviceChannel),
    handlingDepartmentId: trimToNull(data.handlingDepartmentId),
    defaultHandlerId: trimToNull(data.defaultHandlerId),
    expectedHours: data.expectedHours ?? null,
    requireConfirmation: data.requireConfirmation ?? null,
    requireReview: data.requireReview ?? null,
    status: trimToNull(data.status),
    sortOrder: data.sortOrder ?? null,
    remark: trimToNull(data.remark)
  }
}

function requirementBody(item: ServiceItemRequirementPayload): Record<string, unknown> {
  return {
    requirementType: item.requirementType.trim(),
    requirementName: item.requirementName.trim(),
    requirementDesc: trimToNull(item.requirementDesc),
    isRequired: item.isRequired ?? null,
    sortOrder: item.sortOrder ?? null
  }
}

export async function listServiceItems(query: ServiceItemQuery): Promise<PageResult<ServiceItemVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      categoryId: query.categoryId?.trim() || undefined,
      status: query.status?.trim() || undefined,
      serviceChannel: query.serviceChannel?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<ServiceItemVO>(unwrapResponse<unknown>(response))
}

export async function getServiceItem(id: Id, companyId: Id): Promise<ServiceItemVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ServiceItemVO>(response)
}

export async function listServiceItemRequirements(
  id: Id,
  companyId: Id
): Promise<ServiceItemRequirementVO[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/requirements`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return normalizeRows<ServiceItemRequirementVO>(unwrapResponse<unknown>(response))
}

export async function createServiceItem(data: ServiceItemUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
  return unwrapResponse<string>(response)
}

export async function updateServiceItem(id: Id, data: ServiceItemUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
}

export async function enableServiceItem(
  id: Id,
  companyId: Id,
  data?: ServiceCatalogActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/enable`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: {
      reason: trimToNull(data?.reason),
      comment: trimToNull(data?.comment)
    },
    headers: idempotentHeaders()
  })
}

export async function disableServiceItem(
  id: Id,
  companyId: Id,
  data?: ServiceCatalogActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/disable`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: {
      reason: trimToNull(data?.reason),
      comment: trimToNull(data?.comment)
    },
    headers: idempotentHeaders()
  })
}

export async function replaceServiceItemRequirements(
  id: Id,
  companyId: Id,
  requirements: ServiceItemRequirementPayload[]
): Promise<ServiceItemRequirementVO[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/requirements`,
    method: 'put',
    params: { companyId: requireCompany(companyId) },
    data: requirements.map((item: ServiceItemRequirementPayload) => requirementBody(item)),
    headers: idempotentHeaders()
  })
  return normalizeRows<ServiceItemRequirementVO>(unwrapResponse<unknown>(response))
}
