import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ViolationActionPayload,
  ViolationQuery,
  ViolationUpsertPayload,
  ViolationVO
} from '@/types/gad/vehicle/violation'

/**
 * GAD-08 车辆违章 API（`/gad/vehicle/violation`）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /、PUT /{id}、POST /{id}/handle、
 *   POST /{id}/dispute、POST /{id}/complete、POST /{id}/cancel；
 * - 写请求均携带 Idempotency-Key；
 * - 状态机：UNPROCESSED/DISPUTED→PROCESSING；UNPROCESSED/PROCESSING→DISPUTED；
 *   PROCESSING→COMPLETED；UNPROCESSED/PROCESSING/DISPUTED→CANCELLED；
 * - 仅 UNPROCESSED/DISPUTED 可编辑；动作原因字段取第一个非空值并截断 500。
 */

const BASE_URL = '/gad/vehicle/violation'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，车辆违章必须按公司隔离')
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
  return `gad-vehicle-violation-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function upsertBody(data: ViolationUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    siteId: data.siteId.trim(),
    vehicleId: data.vehicleId.trim(),
    driverId: trimText(data.driverId),
    tripId: trimText(data.tripId),
    violationAt: toBodyDateTime(data.violationAt),
    violationLocation: trimText(data.violationLocation),
    violationType: (data.violationType ?? '').trim(),
    violationDescription: trimText(data.violationDescription),
    penaltyAmount: data.penaltyAmount ?? null,
    currencyCode: trimText(data.currencyCode),
    penaltyPoints: data.penaltyPoints ?? null,
    responsibilityType: trimText(data.responsibilityType),
    expenseId: trimText(data.expenseId),
    fileRelationId: trimText(data.fileRelationId),
    remark: trimText(data.remark)
  }
}

function actionBody(data: ViolationActionPayload): Record<string, unknown> {
  return {
    reason: trimText(data.reason),
    comment: trimText(data.comment),
    remark: trimText(data.remark)
  }
}

export async function listViolations(query: ViolationQuery): Promise<PageResult<ViolationVO>> {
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
      handlingStatus: query.handlingStatus?.trim() || undefined,
      responsibilityType: query.responsibilityType?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<ViolationVO>(unwrapResponse<unknown>(response))
}

export async function getViolation(id: Id, companyId: Id): Promise<ViolationVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ViolationVO>(response)
}

export async function createViolation(data: ViolationUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateViolation(id: Id, data: ViolationUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
}

export async function handleViolation(id: Id, data: ViolationActionPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/handle`,
    method: 'post',
    params: { companyId: requireCompany(data.companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function disputeViolation(id: Id, data: ViolationActionPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/dispute`,
    method: 'post',
    params: { companyId: requireCompany(data.companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function completeViolation(id: Id, data: ViolationActionPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/complete`,
    method: 'post',
    params: { companyId: requireCompany(data.companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function cancelViolation(id: Id, data: ViolationActionPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(data.companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}
