import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  TripDepartPayload,
  TripDetailVO,
  TripQuery,
  TripReturnPayload,
  TripStopInput,
  TripUpsertPayload,
  TripVO
} from '@/types/gad/vehicle/trip'

/**
 * GAD-08 车辆行程 API（`/gad/vehicle/trip`）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /、PUT /{id}、PUT /{id}/stops、
 *   POST /{id}/depart、POST /{id}/return、POST /{id}/complete、POST /{id}/cancel；
 * - 写请求均携带 Idempotency-Key；
 * - 状态机：PREPARED→DEPARTED→RETURNED→COMPLETED；PREPARED→CANCELLED；
 * - 仅 PREPARED 可编辑；PREPARED/DEPARTED 可整体替换停靠点（空数组清空）；
 * - 出车里程/运行小时不得低于车辆当前值，收车里程/运行小时不得低于出车值（由后端校验）。
 */

const BASE_URL = '/gad/vehicle/trip'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，车辆行程必须按公司隔离')
  }
  return value
}

function trimText(value?: string | null): string | null {
  const text = (value ?? '').trim()
  return text === '' ? null : text
}

function toBodyDateTime(value?: string | null): string | null {
  const text = (value ?? '').trim()
  if (text === '') return null
  return text.replace('T', ' ').slice(0, 19)
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-vehicle-trip-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function upsertBody(data: TripUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    siteId: data.siteId.trim(),
    dispatchId: trimText(data.dispatchId),
    taskId: trimText(data.taskId),
    applicationId: trimText(data.applicationId),
    vehicleId: data.vehicleId.trim(),
    driverId: trimText(data.driverId),
    tripType: data.tripType,
    plannedDepartureAt: toBodyDateTime(data.plannedDepartureAt)
  }
}

export async function listTrips(query: TripQuery): Promise<PageResult<TripVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      siteId: query.siteId?.trim() || undefined,
      vehicleId: query.vehicleId?.trim() || undefined,
      driverId: query.driverId?.trim() || undefined,
      dispatchId: query.dispatchId?.trim() || undefined,
      taskId: query.taskId?.trim() || undefined,
      applicationId: query.applicationId?.trim() || undefined,
      tripType: query.tripType?.trim() || undefined,
      tripStatus: query.tripStatus?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<TripVO>(unwrapResponse<unknown>(response))
}

export async function getTrip(id: Id, companyId: Id): Promise<TripDetailVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<TripDetailVO>(response)
}

export async function createTrip(data: TripUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateTrip(id: Id, data: TripUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
}

export async function replaceTripStops(
  id: Id,
  companyId: Id,
  stops: TripStopInput[]
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/stops`,
    method: 'put',
    params: { companyId: requireCompany(companyId) },
    data: stops.map((stop: TripStopInput) => ({
      stopSequence: stop.stopSequence,
      stopType: stop.stopType,
      locationId: trimText(stop.locationId),
      addressSnapshot: trimText(stop.addressSnapshot),
      plannedArrivalAt: toBodyDateTime(stop.plannedArrivalAt),
      actualArrivalAt: toBodyDateTime(stop.actualArrivalAt),
      plannedDepartureAt: toBodyDateTime(stop.plannedDepartureAt),
      actualDepartureAt: toBodyDateTime(stop.actualDepartureAt),
      stopDescription: trimText(stop.stopDescription)
    })),
    headers: idempotentHeaders()
  })
}

export async function departTrip(id: Id, data: TripDepartPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/depart`,
    method: 'post',
    params: { companyId: requireCompany(data.companyId) },
    data: {
      actualDepartureAt: toBodyDateTime(data.actualDepartureAt),
      departureMileage: data.departureMileage ?? null,
      departureOperatingHours: data.departureOperatingHours ?? null,
      departureLocationId: trimText(data.departureLocationId),
      departureRemark: trimText(data.departureRemark)
    },
    headers: idempotentHeaders()
  })
}

export async function returnTrip(id: Id, data: TripReturnPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/return`,
    method: 'post',
    params: { companyId: requireCompany(data.companyId) },
    data: {
      actualReturnAt: toBodyDateTime(data.actualReturnAt),
      returnMileage: data.returnMileage ?? null,
      returnOperatingHours: data.returnOperatingHours ?? null,
      returnLocationId: trimText(data.returnLocationId),
      returnRemark: trimText(data.returnRemark),
      abnormalFlag: data.abnormalFlag ?? 0,
      abnormalDescription: trimText(data.abnormalDescription)
    },
    headers: idempotentHeaders()
  })
}

export async function completeTrip(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/complete`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function cancelTrip(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}
