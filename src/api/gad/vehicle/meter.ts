import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type { MeterCreatePayload, MeterQuery, MeterVO } from '@/types/gad/vehicle/meter'

/**
 * GAD-08 车辆里程/仪表记录 API（`/gad/vehicle/meter`）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /（登记）、POST /{id}/confirm（复核）；
 * - 写请求均携带 Idempotency-Key；
 * - 里程与运行小时至少填一项，非修正记录不得低于上次值；CORRECTION 必须填修正原因；
 * - 复核仅可一次，修正记录复核人不得与登记人相同（由后端校验）。
 */

const BASE_URL = '/gad/vehicle/meter'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，车辆里程记录必须按公司隔离')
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
  return `gad-vehicle-meter-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

export async function listVehicleMeters(query: MeterQuery): Promise<PageResult<MeterVO>> {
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
      recordType: query.recordType?.trim() || undefined,
      sourceType: query.sourceType?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<MeterVO>(unwrapResponse<unknown>(response))
}

export async function getVehicleMeter(id: Id, companyId: Id): Promise<MeterVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<MeterVO>(response)
}

export async function createVehicleMeter(data: MeterCreatePayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      companyId: requireCompany(data.companyId),
      siteId: data.siteId.trim(),
      vehicleId: data.vehicleId.trim(),
      tripId: trimText(data.tripId),
      recordType: data.recordType,
      recordedAt: toBodyDateTime(data.recordedAt),
      mileageValue: data.mileageValue ?? null,
      operatingHoursValue: data.operatingHoursValue ?? null,
      sourceType: data.sourceType ?? 'MANUAL',
      sourceReference: trimText(data.sourceReference),
      correctionReason: trimText(data.correctionReason)
    },
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function confirmVehicleMeter(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}
