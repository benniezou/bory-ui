import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  Id,
  VehicleEnergyQuery,
  VehicleEnergyUpsertPayload,
  VehicleEnergyVO
} from '@/types/gad/vehicle/energy'

/**
 * GAD-08 车辆能源补给记录 API（`/gad/vehicle/energy`）。
 *
 * - 列表 `GET /list`、详情 `GET /{id}?companyId=`；
 * - 新增 `POST`（缺省 CONFIRMED，可指定 DRAFT/CONFIRMED）、编辑 `PUT /{id}`（仅 DRAFT）；
 * - 确认 `POST /{id}/confirm`（仅 DRAFT→CONFIRMED）、冲销 `POST /{id}/reverse`（仅 CONFIRMED→REVERSED）；
 * - 写接口均声明 `Idempotency-Key` 且服务层强制校验，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/vehicle/energy'

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司ID，能源记录必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-veng-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function buildUpsertBody(payload: VehicleEnergyUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(payload.companyId),
    siteId: payload.siteId.trim(),
    vehicleId: payload.vehicleId.trim(),
    energyType: payload.energyType,
    supplyAt: payload.supplyAt.trim(),
    supplierId: idOrNull(payload.supplierId),
    supplierName: trimOrNull(payload.supplierName),
    quantity: payload.quantity,
    unitCode: trimOrNull(payload.unitCode),
    unitPrice: numOrNull(payload.unitPrice),
    totalAmount: payload.totalAmount,
    currencyCode: payload.currencyCode.trim(),
    mileageReading: numOrNull(payload.mileageReading),
    operatingHours: numOrNull(payload.operatingHours),
    energyCardNo: trimOrNull(payload.energyCardNo),
    externalTransactionNo: trimOrNull(payload.externalTransactionNo),
    sourceType: payload.sourceType,
    recordStatus: trimOrNull(payload.recordStatus),
    remark: trimOrNull(payload.remark)
  }
}

export async function listEnergies(query: VehicleEnergyQuery): Promise<PageResult<VehicleEnergyVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      siteId: query.siteId?.trim() || undefined,
      vehicleId: query.vehicleId?.trim() || undefined,
      energyType: query.energyType || undefined,
      sourceType: query.sourceType || undefined,
      recordStatus: query.recordStatus || undefined,
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<VehicleEnergyVO>(unwrapResponse<unknown>(response))
}

export async function getEnergy(id: Id, companyId: Id): Promise<VehicleEnergyVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VehicleEnergyVO>(response)
}

export async function createEnergy(payload: VehicleEnergyUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateEnergy(id: Id, payload: VehicleEnergyUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function confirmEnergy(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function reverseEnergy(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/reverse`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}
