import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  VehicleInsuranceActionPayload,
  VehicleInsuranceQuery,
  VehicleInsuranceUpsertPayload,
  VehicleInsuranceVO
} from '@/types/gad/vehicle/insurance'

/**
 * GAD-08 车辆保险 API（`/gad/vehicle/insurance`）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /、PUT /{id}、POST /{id}/cancel；
 * - 写请求均携带 Idempotency-Key；
 * - 保单号公司内唯一；仅 ACTIVE 可编辑/取消，编辑时不允许变更车辆。
 */

const BASE_URL = '/gad/vehicle/insurance'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，车辆保险必须按公司隔离')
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
  return `gad-vehicle-insurance-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function upsertBody(data: VehicleInsuranceUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    vehicleId: data.vehicleId.trim(),
    insuranceType: data.insuranceType,
    insuranceCompany: (data.insuranceCompany ?? '').trim(),
    policyNo: (data.policyNo ?? '').trim(),
    insuredAmount: data.insuredAmount ?? null,
    premiumAmount: data.premiumAmount ?? null,
    currencyCode: trimText(data.currencyCode),
    effectiveFrom: data.effectiveFrom.trim(),
    effectiveTo: data.effectiveTo.trim(),
    fileRelationId: trimText(data.fileRelationId),
    remark: trimText(data.remark)
  }
}

function actionBody(data: VehicleInsuranceActionPayload): Record<string, unknown> {
  return {
    reason: trimText(data.reason),
    comment: trimText(data.comment),
    remark: trimText(data.remark)
  }
}

export async function listVehicleInsurances(
  query: VehicleInsuranceQuery
): Promise<PageResult<VehicleInsuranceVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      vehicleId: query.vehicleId?.trim() || undefined,
      insuranceType: query.insuranceType?.trim() || undefined,
      insuranceStatus: query.insuranceStatus?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<VehicleInsuranceVO>(unwrapResponse<unknown>(response))
}

export async function getVehicleInsurance(id: Id, companyId: Id): Promise<VehicleInsuranceVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VehicleInsuranceVO>(response)
}

export async function createVehicleInsurance(
  data: VehicleInsuranceUpsertPayload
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

export async function updateVehicleInsurance(
  id: Id,
  data: VehicleInsuranceUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
}

export async function cancelVehicleInsurance(
  id: Id,
  data: VehicleInsuranceActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(data.companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}
