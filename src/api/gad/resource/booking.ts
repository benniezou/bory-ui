import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ResourceBookingActionPayload,
  ResourceBookingQuery,
  ResourceBookingUpsertPayload,
  ResourceBookingVO
} from '@/types/gad/resource/booking'

/**
 * GAD-03 资源预约 API（`/gad/resource/booking`）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /、PUT /{id}、POST /{id}/submit、POST /{id}/confirm、
 *   POST /{id}/reject、POST /{id}/checkin、POST /{id}/checkout、POST /{id}/cancel、POST /{id}/noshow；
 * - 所有写接口声明 Idempotency-Key，每次请求生成新 UUID；
 * - 仅 SHARED 管理模式资源可预约，草稿可编辑，提交/确认/签到/签退/未到场均为无请求体动作。
 */

const BASE_URL = '/gad/resource/booking'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function trimText(value?: string | null): string | null {
  const text = (value ?? '').trim()
  return text === '' ? null : text
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，请先选择公司')
  }
  return value
}

function optionalCompany(companyId?: Id | null): string | undefined {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  return value === '' ? undefined : value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-resource-booking-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function mapUpsertBody(data: ResourceBookingUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    resourceId: (data.resourceId ?? '').trim(),
    applicantDeptId: trimText(data.applicantDeptId),
    bookingPurpose: (data.bookingPurpose ?? '').trim(),
    startAt: trimText(data.startAt),
    endAt: trimText(data.endAt),
    bookingQty: data.bookingQty ?? 1,
    attendeeCount: data.attendeeCount ?? null,
    ruleVersion: data.ruleVersion ?? null
  }
}

async function postBookingAction(
  id: Id,
  action: 'submit' | 'confirm' | 'checkin' | 'checkout' | 'noshow',
  companyId?: Id | null
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/${action}`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

// ---------------------------------------------------------------- 查询

export async function listResourceBookings(
  query: ResourceBookingQuery
): Promise<PageResult<ResourceBookingVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      resourceId: trimText(query.resourceId) ?? undefined,
      status: trimText(query.status) ?? undefined,
      applicantId: trimText(query.applicantId) ?? undefined,
      keyword: trimText(query.keyword) ?? undefined
    }
  })
  return normalizePage<ResourceBookingVO>(unwrapResponse<unknown>(response))
}

export async function getResourceBooking(id: Id, companyId?: Id | null): Promise<ResourceBookingVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: optionalCompany(companyId) }
  })
  return unwrapResponse<ResourceBookingVO>(response)
}

// ---------------------------------------------------------------- 维护

export async function createResourceBooking(data: ResourceBookingUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: mapUpsertBody(data),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateResourceBooking(
  id: Id,
  data: ResourceBookingUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: mapUpsertBody(data),
    headers: idempotentHeaders()
  })
}

// ---------------------------------------------------------------- 流程动作

export async function submitResourceBooking(id: Id, companyId?: Id | null): Promise<void> {
  await postBookingAction(id, 'submit', companyId)
}

export async function confirmResourceBooking(id: Id, companyId?: Id | null): Promise<void> {
  await postBookingAction(id, 'confirm', companyId)
}

export async function checkinResourceBooking(id: Id, companyId?: Id | null): Promise<void> {
  await postBookingAction(id, 'checkin', companyId)
}

export async function checkoutResourceBooking(id: Id, companyId?: Id | null): Promise<void> {
  await postBookingAction(id, 'checkout', companyId)
}

export async function noshowResourceBooking(id: Id, companyId?: Id | null): Promise<void> {
  await postBookingAction(id, 'noshow', companyId)
}

export async function rejectResourceBooking(
  id: Id,
  data: ResourceBookingActionPayload,
  companyId?: Id | null
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/reject`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { changeReason: trimText(data.reason) },
    headers: idempotentHeaders()
  })
}

export async function cancelResourceBooking(
  id: Id,
  data: ResourceBookingActionPayload,
  companyId?: Id | null
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { cancelReason: trimText(data.cancelReason) },
    headers: idempotentHeaders()
  })
}
