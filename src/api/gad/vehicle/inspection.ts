import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  VehicleInspectionCreatePayload,
  VehicleInspectionQuery,
  VehicleInspectionRectifyPayload,
  VehicleInspectionVO
} from '@/types/gad/vehicle/inspection'

/**
 * GAD-08 车辆年检/检验 API（`/gad/vehicle/inspection`）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /、POST /{id}/rectify；
 * - 创建/整改写请求均携带 Idempotency-Key；
 * - 创建时整改状态由后端按检验结果归一：FAIL→PENDING、PASS→NOT_REQUIRED、
 *   CONDITIONAL→NOT_REQUIRED/PENDING。
 */

const BASE_URL = '/gad/vehicle/inspection'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，车辆年检记录必须按公司隔离')
  }
  return value
}

function trimText(value?: string | null): string | null {
  const text = (value ?? '').trim()
  return text === '' ? null : text
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-vehicle-inspection-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

export async function listVehicleInspections(
  query: VehicleInspectionQuery
): Promise<PageResult<VehicleInspectionVO>> {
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
      inspectionType: query.inspectionType?.trim() || undefined,
      inspectionResult: query.inspectionResult?.trim() || undefined,
      rectificationStatus: query.rectificationStatus?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<VehicleInspectionVO>(unwrapResponse<unknown>(response))
}

export async function getVehicleInspection(id: Id, companyId: Id): Promise<VehicleInspectionVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VehicleInspectionVO>(response)
}

export async function createVehicleInspection(
  data: VehicleInspectionCreatePayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      companyId: requireCompany(data.companyId),
      siteId: data.siteId.trim(),
      vehicleId: data.vehicleId.trim(),
      inspectionType: data.inspectionType,
      inspectionDate: data.inspectionDate.trim(),
      nextInspectionDate: trimText(data.nextInspectionDate),
      inspectionOrg: trimText(data.inspectionOrg),
      inspectionResult: data.inspectionResult,
      inspectionFee: data.inspectionFee ?? null,
      currencyCode: trimText(data.currencyCode),
      defectDescription: trimText(data.defectDescription),
      rectificationStatus: trimText(data.rectificationStatus),
      fileRelationId: trimText(data.fileRelationId)
    },
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function rectifyVehicleInspection(
  id: Id,
  data: VehicleInspectionRectifyPayload
): Promise<void> {
  const companyId = requireCompany(data.companyId)
  const remark = trimText(data.remark)
  const comment = trimText(data.comment)
  await request({
    url: `${BASE_URL}/${idPath(id)}/rectify`,
    method: 'post',
    params: {
      companyId,
      ...(remark === null ? {} : { remark })
    },
    data: { remark, comment },
    headers: idempotentHeaders()
  })
}
