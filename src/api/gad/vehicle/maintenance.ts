import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  VehicleMaintenanceActionPayload,
  VehicleMaintenanceDetailVO,
  VehicleMaintenanceFinishPayload,
  VehicleMaintenanceLineInput,
  VehicleMaintenanceQuery,
  VehicleMaintenanceStartPayload,
  VehicleMaintenanceUpsertPayload,
  VehicleMaintenanceVO
} from '@/types/gad/vehicle/maintenance'

/**
 * GAD-08 车辆维修保养 API（`/gad/vehicle/maintenance`）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /、PUT /{id}、PUT /{id}/lines、
 *   POST /{id}/confirm、POST /{id}/start、POST /{id}/finish、POST /{id}/accept、POST /{id}/cancel；
 * - 写请求均携带 Idempotency-Key；
 * - 状态机：REGISTERED→CONFIRMED→IN_PROGRESS→WAITING_ACCEPTANCE→COMPLETED；
 *   REGISTERED/CONFIRMED/IN_PROGRESS→CANCELLED；
 * - 仅 REGISTERED/CONFIRMED 可编辑信息与维护明细；
 * - 明细维护为全量替换（`lines` 数组），非空时由后端汇总明细金额回写维修保养金额。
 */

const BASE_URL = '/gad/vehicle/maintenance'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，车辆维修保养必须按公司隔离')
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

function toQueryDateTime(value?: string | null): string | undefined {
  const text = (value ?? '').trim()
  if (text === '') return undefined
  return text.replace('T', ' ').replace(' ', 'T').slice(0, 19)
}

function decimalValue(value?: number | string | null): number | string | null {
  if (value === null || value === undefined) return null
  if (typeof value === 'number') return Number.isNaN(value) ? null : value
  const text = value.trim()
  return text === '' ? null : text
}

function trimId(value?: Id | null): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text === '' ? null : text
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-vehicle-maintenance-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function upsertBody(data: VehicleMaintenanceUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    siteId: String(data.siteId).trim(),
    vehicleId: String(data.vehicleId).trim(),
    maintenanceType: data.maintenanceType,
    maintenanceSource: data.maintenanceSource ?? null,
    sourceRecordId: trimId(data.sourceRecordId),
    maintenanceTitle: (data.maintenanceTitle ?? '').trim(),
    problemDescription: trimText(data.problemDescription),
    maintenanceVendorId: trimId(data.maintenanceVendorId),
    maintenanceVendorName: trimText(data.maintenanceVendorName),
    plannedStartAt: toBodyDateTime(data.plannedStartAt),
    actualStartAt: toBodyDateTime(data.actualStartAt),
    actualEndAt: toBodyDateTime(data.actualEndAt),
    mileageReading: decimalValue(data.mileageReading),
    operatingHours: decimalValue(data.operatingHours),
    maintenanceAmount: decimalValue(data.maintenanceAmount),
    currencyCode: trimText(data.currencyCode),
    vehicleUnavailable: data.vehicleUnavailable ?? null,
    remark: trimText(data.remark)
  }
}

function lineBody(line: VehicleMaintenanceLineInput): Record<string, unknown> {
  return {
    lineNo: line.lineNo,
    itemType: line.itemType,
    itemName: (line.itemName ?? '').trim(),
    itemDescription: trimText(line.itemDescription),
    quantity: decimalValue(line.quantity),
    unitCode: trimText(line.unitCode),
    unitPrice: decimalValue(line.unitPrice),
    lineAmount: decimalValue(line.lineAmount),
    resultDescription: trimText(line.resultDescription)
  }
}

export async function listVehicleMaintenances(
  query: VehicleMaintenanceQuery
): Promise<PageResult<VehicleMaintenanceVO>> {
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
      maintenanceType: query.maintenanceType?.trim() || undefined,
      maintenanceSource: query.maintenanceSource?.trim() || undefined,
      maintenanceStatus: query.maintenanceStatus?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined,
      dateFrom: toQueryDateTime(query.dateFrom),
      dateTo: toQueryDateTime(query.dateTo)
    }
  })
  return normalizePage<VehicleMaintenanceVO>(unwrapResponse<unknown>(response))
}

export async function getVehicleMaintenance(
  id: Id,
  companyId: Id
): Promise<VehicleMaintenanceDetailVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VehicleMaintenanceDetailVO>(response)
}

export async function createVehicleMaintenance(
  data: VehicleMaintenanceUpsertPayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateVehicleMaintenance(
  id: Id,
  data: VehicleMaintenanceUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
}

export async function replaceVehicleMaintenanceLines(
  id: Id,
  companyId: Id,
  lines: VehicleMaintenanceLineInput[]
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/lines`,
    method: 'put',
    params: { companyId: requireCompany(companyId) },
    data: { lines: lines.map((line: VehicleMaintenanceLineInput) => lineBody(line)) },
    headers: idempotentHeaders()
  })
}

export async function confirmVehicleMaintenance(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function startVehicleMaintenance(
  id: Id,
  data: VehicleMaintenanceStartPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/start`,
    method: 'post',
    params: { companyId: requireCompany(data.companyId) },
    data: {
      actualStartAt: toBodyDateTime(data.actualStartAt),
      reason: trimText(data.reason)
    },
    headers: idempotentHeaders()
  })
}

export async function finishVehicleMaintenance(
  id: Id,
  data: VehicleMaintenanceFinishPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/finish`,
    method: 'post',
    params: { companyId: requireCompany(data.companyId) },
    data: {
      actualEndAt: toBodyDateTime(data.actualEndAt),
      reason: trimText(data.reason)
    },
    headers: idempotentHeaders()
  })
}

export async function acceptVehicleMaintenance(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/accept`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function cancelVehicleMaintenance(
  id: Id,
  data: VehicleMaintenanceActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(data.companyId) },
    data: {
      reason: trimText(data.reason),
      comment: trimText(data.comment),
      remark: trimText(data.remark)
    },
    headers: idempotentHeaders()
  })
}
