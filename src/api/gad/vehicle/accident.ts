import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  Id,
  VehicleAccidentActionPayload,
  VehicleAccidentQuery,
  VehicleAccidentResolvePayload,
  VehicleAccidentUpsertPayload,
  VehicleAccidentVO
} from '@/types/gad/vehicle/accident'

/**
 * GAD-08 车辆事故记录 API（`/gad/vehicle/accident`）。
 *
 * - 列表 `GET /list`、详情 `GET /{id}?companyId=`；
 * - 新增 `POST`（REPORTED）、编辑 `PUT /{id}`（CLOSED 不可改）；
 * - 动作：调查 `POST /{id}/investigate`（REPORTED→INVESTIGATING）、处理 `POST /{id}/process`
 *   （INVESTIGATING→PROCESSING）、解决 `POST /{id}/resolve`（PROCESSING→RESOLVED，调查结论必填）、
 *   结案 `POST /{id}/close`（RESOLVED→CLOSED）；动作请求体均可选；
 * - 写接口均声明 `Idempotency-Key` 且服务层强制校验，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/vehicle/accident'

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司ID，事故记录必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-vacc-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function numOrNull(value?: number | null): number | null {
  if (value === null || value === undefined || Number.isNaN(value)) return null
  return value
}

function buildUpsertBody(payload: VehicleAccidentUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(payload.companyId),
    siteId: payload.siteId.trim(),
    vehicleId: payload.vehicleId.trim(),
    driverId: idOrNull(payload.driverId),
    tripId: idOrNull(payload.tripId),
    accidentAt: payload.accidentAt.trim(),
    accidentLocation: trimOrNull(payload.accidentLocation),
    accidentType: payload.accidentType,
    severityLevel: payload.severityLevel,
    accidentDescription: payload.accidentDescription.trim(),
    injuryDescription: trimOrNull(payload.injuryDescription),
    propertyLossAmount: numOrNull(payload.propertyLossAmount),
    currencyCode: trimOrNull(payload.currencyCode),
    responsibilityType: trimOrNull(payload.responsibilityType),
    fileRelationId: idOrNull(payload.fileRelationId),
    remark: trimOrNull(payload.remark)
  }
}

export async function listAccidents(
  query: VehicleAccidentQuery
): Promise<PageResult<VehicleAccidentVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      siteId: query.siteId?.trim() || undefined,
      vehicleId: query.vehicleId?.trim() || undefined,
      driverId: query.driverId?.trim() || undefined,
      handlingStatus: query.handlingStatus || undefined,
      accidentType: query.accidentType || undefined,
      severityLevel: query.severityLevel || undefined,
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<VehicleAccidentVO>(unwrapResponse<unknown>(response))
}

export async function getAccident(id: Id, companyId: Id): Promise<VehicleAccidentVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VehicleAccidentVO>(response)
}

export async function createAccident(payload: VehicleAccidentUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateAccident(id: Id, payload: VehicleAccidentUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

function buildActionBody(payload: VehicleAccidentActionPayload): Record<string, unknown> {
  return { reason: trimOrNull(payload.reason) }
}

export async function investigateAccident(
  id: Id,
  payload: VehicleAccidentActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/investigate`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: buildActionBody(payload),
    headers: idempotentHeaders()
  })
}

export async function processAccident(
  id: Id,
  payload: VehicleAccidentActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/process`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: buildActionBody(payload),
    headers: idempotentHeaders()
  })
}

export async function resolveAccident(
  id: Id,
  payload: VehicleAccidentResolvePayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/resolve`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      investigationResult: trimOrNull(payload.investigationResult),
      correctiveAction: trimOrNull(payload.correctiveAction),
      reason: trimOrNull(payload.reason)
    },
    headers: idempotentHeaders()
  })
}

export async function closeAccident(
  id: Id,
  payload: VehicleAccidentActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/close`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: buildActionBody(payload),
    headers: idempotentHeaders()
  })
}
