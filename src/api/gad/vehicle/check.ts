import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  Id,
  VehicleCheckCreatePayload,
  VehicleCheckQuery,
  VehicleCheckRecordVO
} from '@/types/gad/vehicle/check'

/**
 * GAD-08.10 车辆日常安全检查记录 API（`/gad/vehicle/check`）。
 *
 * - 列表 `GET /list`（dateFrom/dateTo 为 LocalDateTime，查询时转 ISO `T` 分隔）；
 * - 详情 `GET /{id}?companyId=`；
 * - 登记 `POST`（checkAt 以 `yyyy-MM-dd HH:mm:ss` 提交，checkNo 由服务端生成）；
 * - 复核 `POST /{id}/confirm?companyId=`（仅未复核记录可确认一次）；
 * - 写接口均声明 `Idempotency-Key` 且服务层强制校验，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/vehicle/check'

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司ID，车辆检查记录必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-vchk-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function toQueryDateTime(value?: string | null): string | undefined {
  const text = (value ?? '').trim()
  if (text === '') return undefined
  return text.replace('T', ' ').replace(' ', 'T').slice(0, 19)
}

function trimOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function numOrNull(value?: number | null): number | null {
  if (value === null || value === undefined || Number.isNaN(value)) return null
  return value
}

export async function listChecks(
  query: VehicleCheckQuery
): Promise<PageResult<VehicleCheckRecordVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      siteId: query.siteId?.trim() || undefined,
      vehicleId: query.vehicleId?.trim() || undefined,
      checkType: query.checkType || undefined,
      checkResult: query.checkResult || undefined,
      checkerId: query.checkerId?.trim() || undefined,
      dateFrom: toQueryDateTime(query.dateFrom),
      dateTo: toQueryDateTime(query.dateTo),
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<VehicleCheckRecordVO>(unwrapResponse<unknown>(response))
}

export async function getCheck(id: Id, companyId: Id): Promise<VehicleCheckRecordVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VehicleCheckRecordVO>(response)
}

export async function createCheck(payload: VehicleCheckCreatePayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      companyId: requireCompany(payload.companyId),
      siteId: payload.siteId.trim(),
      vehicleId: payload.vehicleId.trim(),
      checkType: payload.checkType,
      checkAt: payload.checkAt.trim(),
      checkerId: payload.checkerId.trim(),
      checkerName: payload.checkerName.trim(),
      mileageReading: numOrNull(payload.mileageReading),
      operatingHours: numOrNull(payload.operatingHours),
      checkResult: payload.checkResult,
      defectCount: numOrNull(payload.defectCount),
      vehicleRestricted: numOrNull(payload.vehicleRestricted),
      remark: trimOrNull(payload.remark)
    },
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function confirmCheck(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}
