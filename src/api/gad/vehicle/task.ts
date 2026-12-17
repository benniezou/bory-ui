import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  VehicleTaskAssignPayload,
  VehicleTaskQuery,
  VehicleTaskUpsertPayload,
  VehicleTaskVO
} from '@/types/gad/vehicle/task'

/**
 * GAD-08 车辆任务 API（`/gad/vehicle/task`）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /、PUT /{id}、POST /{id}/assign、
 *   POST /{id}/start、POST /{id}/complete、POST /{id}/cancel；
 * - 写请求均携带 Idempotency-Key；
 * - 状态机：REGISTERED→ASSIGNED→IN_PROGRESS→COMPLETED；REGISTERED/ASSIGNED→CANCELLED；
 * - 仅 REGISTERED 可编辑；计划结束时间若填写须晚于计划开始时间。
 */

const BASE_URL = '/gad/vehicle/task'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，车辆任务必须按公司隔离')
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
  return `gad-vehicle-task-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function upsertBody(data: VehicleTaskUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    siteId: data.siteId.trim(),
    taskType: data.taskType,
    taskName: (data.taskName ?? '').trim(),
    taskDescription: trimText(data.taskDescription),
    vehicleId: trimText(data.vehicleId),
    driverId: trimText(data.driverId),
    plannedStartAt: toBodyDateTime(data.plannedStartAt),
    plannedEndAt: toBodyDateTime(data.plannedEndAt),
    startLocationId: trimText(data.startLocationId),
    endLocationId: trimText(data.endLocationId),
    remark: trimText(data.remark)
  }
}

export async function listVehicleTasks(
  query: VehicleTaskQuery
): Promise<PageResult<VehicleTaskVO>> {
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
      taskType: query.taskType?.trim() || undefined,
      taskStatus: query.taskStatus?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<VehicleTaskVO>(unwrapResponse<unknown>(response))
}

export async function getVehicleTask(id: Id, companyId: Id): Promise<VehicleTaskVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VehicleTaskVO>(response)
}

export async function createVehicleTask(data: VehicleTaskUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateVehicleTask(id: Id, data: VehicleTaskUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
}

export async function assignVehicleTask(id: Id, data: VehicleTaskAssignPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/assign`,
    method: 'post',
    params: { companyId: requireCompany(data.companyId) },
    data: {
      vehicleId: data.vehicleId.trim(),
      driverId: trimText(data.driverId)
    },
    headers: idempotentHeaders()
  })
}

export async function startVehicleTask(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/start`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function completeVehicleTask(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/complete`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function cancelVehicleTask(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}
