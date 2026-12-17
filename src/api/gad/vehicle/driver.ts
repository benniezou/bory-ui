import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  Id,
  VehicleDriverQuery,
  VehicleDriverStatusPayload,
  VehicleDriverUpsertPayload,
  VehicleDriverVO
} from '@/types/gad/vehicle/driver'

/**
 * GAD-08.5 驾驶员/操作人员档案 API（`/gad/vehicle/driver`）。
 *
 * - 列表 `GET /list`、详情 `GET /{id}?companyId=`；
 * - 新增 `POST` / 编辑 `PUT /{id}` 提交 `VehicleDriverUpsertRequest`；
 * - 状态变更 `POST /{id}/status`（后端口径：ACTIVE ⇄ SUSPENDED，ACTIVE/SUSPENDED → INACTIVE 终态）；
 * - 写接口均声明 `Idempotency-Key` 且服务层强制校验，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/vehicle/driver'

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司ID，驾驶员档案必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-vdr-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function buildUpsertBody(payload: VehicleDriverUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(payload.companyId),
    siteId: payload.siteId.trim(),
    employeeId: payload.employeeId.trim(),
    employeeName: payload.employeeName.trim(),
    employeeNo: trimOrNull(payload.employeeNo),
    departmentId: idOrNull(payload.departmentId),
    driverType: payload.driverType,
    mobile: trimOrNull(payload.mobile),
    qualificationStatus: trimOrNull(payload.qualificationStatus),
    effectiveFrom: trimOrNull(payload.effectiveFrom),
    effectiveTo: trimOrNull(payload.effectiveTo),
    remark: trimOrNull(payload.remark)
  }
}

export async function listDrivers(query: VehicleDriverQuery): Promise<PageResult<VehicleDriverVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      siteId: query.siteId?.trim() || undefined,
      driverType: query.driverType || undefined,
      driverStatus: query.driverStatus || undefined,
      qualificationStatus: query.qualificationStatus || undefined,
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<VehicleDriverVO>(unwrapResponse<unknown>(response))
}

export async function getDriver(id: Id, companyId: Id): Promise<VehicleDriverVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VehicleDriverVO>(response)
}

export async function createDriver(payload: VehicleDriverUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateDriver(id: Id, payload: VehicleDriverUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function changeDriverStatus(
  id: Id,
  payload: VehicleDriverStatusPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/status`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      targetStatus: payload.targetStatus,
      reason: trimOrNull(payload.reason)
    },
    headers: idempotentHeaders()
  })
}
