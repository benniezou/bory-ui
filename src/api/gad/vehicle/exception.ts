import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  Id,
  VehicleExceptionClosePayload,
  VehicleExceptionProcessPayload,
  VehicleExceptionQuery,
  VehicleExceptionResolvePayload,
  VehicleExceptionUpsertPayload,
  VehicleExceptionVO
} from '@/types/gad/vehicle/exception'

/**
 * GAD-08 车辆异常及故障登记 API（`/gad/vehicle/exception`）。
 *
 * - 列表 `GET /list`、详情 `GET /{id}?companyId=`；
 * - 新增 `POST`（OPEN）、编辑 `PUT /{id}`（CLOSED 不可改）；
 * - 动作：处理 `POST /{id}/process`（OPEN→PROCESSING，可选 responsibleId/reason）、
 *   解决 `POST /{id}/resolve`（PROCESSING→RESOLVED，处理结果必填 ≤2000）、
 *   关闭 `POST /{id}/close`（RESOLVED→CLOSED，body 可选 ActionRequest）；
 * - 写接口均声明 `Idempotency-Key` 且服务层强制校验，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/vehicle/exception'

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司ID，异常记录必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-vexc-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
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

function buildUpsertBody(payload: VehicleExceptionUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(payload.companyId),
    siteId: payload.siteId.trim(),
    vehicleId: payload.vehicleId.trim(),
    tripId: idOrNull(payload.tripId),
    checkRecordId: idOrNull(payload.checkRecordId),
    exceptionType: payload.exceptionType,
    severityLevel: payload.severityLevel,
    exceptionAt: payload.exceptionAt.trim(),
    exceptionDescription: payload.exceptionDescription.trim(),
    stopVehicle: payload.stopVehicle,
    maintenanceId: idOrNull(payload.maintenanceId)
  }
}

export async function listExceptions(
  query: VehicleExceptionQuery
): Promise<PageResult<VehicleExceptionVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      siteId: query.siteId?.trim() || undefined,
      vehicleId: query.vehicleId?.trim() || undefined,
      handlingStatus: query.handlingStatus || undefined,
      exceptionType: query.exceptionType || undefined,
      severityLevel: query.severityLevel || undefined,
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<VehicleExceptionVO>(unwrapResponse<unknown>(response))
}

export async function getException(id: Id, companyId: Id): Promise<VehicleExceptionVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VehicleExceptionVO>(response)
}

export async function createException(payload: VehicleExceptionUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateException(id: Id, payload: VehicleExceptionUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function processException(
  id: Id,
  payload: VehicleExceptionProcessPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/process`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      responsibleId: idOrNull(payload.responsibleId),
      reason: trimOrNull(payload.reason)
    },
    headers: idempotentHeaders()
  })
}

export async function resolveException(
  id: Id,
  payload: VehicleExceptionResolvePayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/resolve`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      resolution: trimOrNull(payload.resolution),
      reason: trimOrNull(payload.reason)
    },
    headers: idempotentHeaders()
  })
}

export async function closeException(
  id: Id,
  payload: VehicleExceptionClosePayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/close`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: { reason: trimOrNull(payload.reason) },
    headers: idempotentHeaders()
  })
}
