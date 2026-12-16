import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  Id,
  VehicleCreatePayload,
  VehicleEntryParams,
  VehicleExitParams,
  VehiclePage,
  VehicleParkingPayload,
  VehicleQueryParams,
  VehicleVO
} from '@/types/gad/visitor/vehicle'

/**
 * GAD-05 访客管理 - 车辆登记 API（后端 `/gad/visitor/vehicle`）。
 *
 * 契约要点：
 * - 列表 `GET /list`（分页）；详情 `GET /{id}`（含 parkingRecords）；
 * - 登记 `POST`（body）；
 * - 入场 `POST /{id}/entry`、离场 `POST /{id}/exit` 为 query 参数
 *   （companyId/version 必传，entryAt/exitAt 可选，缺省由后端取当前时间）；
 * - 登记停车 `POST /{id}/parking` 为 body（含 version）；
 * - 写接口统一带 `Idempotency-Key`，每次动作生成新键。
 */

const BASE_URL = '/gad/visitor/vehicle'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，访客车辆登记必须按公司隔离查询')
  }
  return value
}

/** Idempotency-Key：浏览器原生 UUID v4，无则退化时间戳+随机串 */
function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-vv-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listVehicles(query: VehicleQueryParams): Promise<VehiclePage> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...query, companyId }
  })
  return normalizePage<VehicleVO>(unwrapResponse<unknown>(response))
}

export async function getVehicle(id: Id, companyId: Id): Promise<VehicleVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VehicleVO>(response)
}

// ---------------------------------------------------------------- 登记 / 入场 / 离场 / 停车

export async function createVehicle(data: VehicleCreatePayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

export async function enterVehicle(id: Id, params: VehicleEntryParams): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/entry`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      entryAt: params.entryAt
    },
    headers: idempotentHeaders()
  })
}

export async function exitVehicle(id: Id, params: VehicleExitParams): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/exit`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      exitAt: params.exitAt
    },
    headers: idempotentHeaders()
  })
}

export async function recordVehicleParking(id: Id, data: VehicleParkingPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/parking`,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}
