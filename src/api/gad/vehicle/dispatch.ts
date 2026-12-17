import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  Id,
  VehicleDispatchCancelPayload,
  VehicleDispatchQuery,
  VehicleDispatchUpsertPayload,
  VehicleDispatchVO
} from '@/types/gad/vehicle/dispatch'

/**
 * GAD-08 车辆派车单 API（`/gad/vehicle/dispatch`）。
 *
 * - 列表 `GET /list`、详情 `GET /{id}?companyId=`；
 * - 新增 `POST` / 编辑 `PUT /{id}`（仅 DRAFT）；
 * - 动作：确认 `POST /{id}/confirm`（DRAFT 且必须已有计划出发/返回时间）、开始 `start`（CONFIRMED）、
 *   归还 `return`（IN_PROGRESS）、完成 `complete`（RETURNED）、取消 `cancel`（DRAFT/CONFIRMED，reason 可选 <=1000）；
 * - 写接口均声明 `Idempotency-Key` 且服务层强制校验，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/vehicle/dispatch'

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司ID，派车单必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-vdsp-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function buildUpsertBody(payload: VehicleDispatchUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(payload.companyId),
    siteId: payload.siteId.trim(),
    applicationId: idOrNull(payload.applicationId),
    vehicleId: payload.vehicleId.trim(),
    driverId: idOrNull(payload.driverId),
    dispatchType: payload.dispatchType,
    dispatchSource: payload.dispatchSource,
    dispatchDate: payload.dispatchDate.trim(),
    plannedDepartureAt: trimOrNull(payload.plannedDepartureAt),
    plannedReturnAt: trimOrNull(payload.plannedReturnAt),
    startLocationId: idOrNull(payload.startLocationId),
    destinationLocationId: idOrNull(payload.destinationLocationId),
    dispatchPurpose: trimOrNull(payload.dispatchPurpose),
    passengerSnapshot: trimOrNull(payload.passengerSnapshot),
    remark: trimOrNull(payload.remark)
  }
}

export async function listDispatches(
  query: VehicleDispatchQuery
): Promise<PageResult<VehicleDispatchVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      siteId: query.siteId?.trim() || undefined,
      applicationId: query.applicationId?.trim() || undefined,
      vehicleId: query.vehicleId?.trim() || undefined,
      driverId: query.driverId?.trim() || undefined,
      dispatchType: query.dispatchType || undefined,
      dispatchSource: query.dispatchSource || undefined,
      dispatchStatus: query.dispatchStatus || undefined,
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<VehicleDispatchVO>(unwrapResponse<unknown>(response))
}

export async function getDispatch(id: Id, companyId: Id): Promise<VehicleDispatchVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VehicleDispatchVO>(response)
}

export async function createDispatch(payload: VehicleDispatchUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateDispatch(id: Id, payload: VehicleDispatchUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function confirmDispatch(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function startDispatch(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/start`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function returnDispatch(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/return`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function completeDispatch(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/complete`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function cancelDispatch(id: Id, payload: VehicleDispatchCancelPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: { reason: trimOrNull(payload.reason) },
    headers: idempotentHeaders()
  })
}
