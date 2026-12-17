import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ServicePlanActionPayload,
  ServicePlanQuery,
  ServicePlanUpsertPayload,
  ServicePlanVO
} from '@/types/gad/canteen/service-plan'

/**
 * GAD-07.8 供餐计划 API（`CanteenServicePlanController`，基路径 `/gad/canteen/service-plan`）。
 *
 * - 查询与详情按 companyId 隔离；
 * - 写接口与 ready/serve/complete/cancel 动作均带 Idempotency-Key 请求头，动作 companyId 为 query；
 * - 仅待供餐计划可修改；取消原因必填；完成供餐可补录实际份数且不得超过计划份数。
 */

const BASE_URL = '/gad/canteen/service-plan'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，供餐计划必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-plan-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function toId(value: Id | number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value)
}

function trimOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const trimmed = String(value).trim()
  return trimmed === '' ? null : trimmed
}

function queryId(value?: Id | null): string | undefined {
  const trimmed = value === null || value === undefined ? '' : String(value).trim()
  return trimmed === '' ? undefined : trimmed
}

function nullableNumber(value?: number | null): number | null {
  return value === null || value === undefined || Number.isNaN(value) ? null : value
}

function buildBody(data: ServicePlanUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    canteenId: queryId(data.canteenId) ?? null,
    planName: trimOrNull(data.planName),
    serviceDate: trimOrNull(data.serviceDate),
    mealPeriodId: queryId(data.mealPeriodId) ?? null,
    menuId: queryId(data.menuId) ?? null,
    expectedPeople: nullableNumber(data.expectedPeople),
    plannedPortions: nullableNumber(data.plannedPortions),
    actualPortions: nullableNumber(data.actualPortions),
    serviceStatus: trimOrNull(data.serviceStatus),
    remark: trimOrNull(data.remark),
    changeReason: trimOrNull(data.changeReason)
  }
}

function buildActionBody(
  payload?: ServicePlanActionPayload,
  includeActual = false
): Record<string, unknown> | undefined {
  const reason = trimOrNull(payload?.reason)
  const actualPortions = includeActual ? nullableNumber(payload?.actualPortions) : null
  if (reason === null && actualPortions === null) return undefined
  const body: Record<string, unknown> = {}
  if (reason !== null) body.reason = reason
  if (actualPortions !== null) body.actualPortions = actualPortions
  return body
}

export async function listServicePlans(query: ServicePlanQuery): Promise<PageResult<ServicePlanVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      canteenId: queryId(query.canteenId),
      mealPeriodId: queryId(query.mealPeriodId),
      serviceStatus: query.serviceStatus?.trim() || undefined,
      serviceDateFrom: query.serviceDateFrom?.trim() || undefined,
      serviceDateTo: query.serviceDateTo?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<ServicePlanVO>(unwrapResponse<unknown>(response))
}

export async function getServicePlan(id: Id, companyId: Id): Promise<ServicePlanVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ServicePlanVO>(response)
}

export async function createServicePlan(data: ServicePlanUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildBody(data),
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | number>(response))
}

export async function updateServicePlan(id: Id, data: ServicePlanUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildBody(data),
    headers: idempotentHeaders()
  })
}

export async function readyServicePlan(
  id: Id,
  companyId: Id,
  payload?: ServicePlanActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/ready`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: buildActionBody(payload),
    headers: idempotentHeaders()
  })
}

export async function serveServicePlan(
  id: Id,
  companyId: Id,
  payload?: ServicePlanActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/serve`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: buildActionBody(payload),
    headers: idempotentHeaders()
  })
}

export async function completeServicePlan(
  id: Id,
  companyId: Id,
  payload?: ServicePlanActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/complete`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: buildActionBody(payload, true),
    headers: idempotentHeaders()
  })
}

export async function cancelServicePlan(
  id: Id,
  companyId: Id,
  payload?: ServicePlanActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: buildActionBody(payload),
    headers: idempotentHeaders()
  })
}
