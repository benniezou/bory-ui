import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  Id,
  VehicleApplicationCancelPayload,
  VehicleApplicationDetailVO,
  VehicleApplicationQuery,
  VehicleApplicationReviewPayload,
  VehicleApplicationUpsertPayload,
  VehicleApplicationVO
} from '@/types/gad/vehicle/application'

/**
 * GAD-08 公务用车申请 API（`/gad/vehicle/application`）。
 *
 * - 列表 `GET /list`（计划出发时间范围转 ISO `T`）、详情 `GET /{id}?companyId=`（含 reviews）；
 * - 新增 `POST` / 编辑 `PUT /{id}`（仅 DRAFT，applicantId/applicantName 仅新建生效）；
 * - 提交 `POST /{id}/submit`（DRAFT）、审核 `POST /{id}/review`（SUBMITTED/UNDER_REVIEW，body 必填）、
 *   撤回 `POST /{id}/withdraw`（SUBMITTED/UNDER_REVIEW）、取消 `POST /{id}/cancel`（DRAFT/SUBMITTED/UNDER_REVIEW/APPROVED）；
 * - 写接口均声明 `Idempotency-Key` 且服务层强制校验，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/vehicle/application'

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司ID，用车申请必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-vapp-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function idOrNull(value?: Id | null): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text === '' ? null : text
}

function numOrNull(value?: number | null): number | null {
  if (value === null || value === undefined || Number.isNaN(value)) return null
  return value
}

function buildUpsertBody(payload: VehicleApplicationUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(payload.companyId),
    siteId: payload.siteId.trim(),
    applicantId: idOrNull(payload.applicantId),
    applicantName: trimOrNull(payload.applicantName),
    departmentId: idOrNull(payload.departmentId),
    departmentName: trimOrNull(payload.departmentName),
    contactMobile: trimOrNull(payload.contactMobile),
    applicationType: trimOrNull(payload.applicationType),
    travelPurpose: payload.travelPurpose.trim(),
    passengerCount: numOrNull(payload.passengerCount),
    departureLocationId: idOrNull(payload.departureLocationId),
    departureAddress: trimOrNull(payload.departureAddress),
    destinationLocationId: idOrNull(payload.destinationLocationId),
    destinationAddress: trimOrNull(payload.destinationAddress),
    plannedDepartureAt: payload.plannedDepartureAt.trim(),
    plannedReturnAt: trimOrNull(payload.plannedReturnAt),
    vehicleCategoryId: idOrNull(payload.vehicleCategoryId),
    remark: trimOrNull(payload.remark)
  }
}

export async function listApplications(
  query: VehicleApplicationQuery
): Promise<PageResult<VehicleApplicationVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      siteId: query.siteId?.trim() || undefined,
      applicantId: query.applicantId?.trim() || undefined,
      applicationType: query.applicationType || undefined,
      applicationStatus: query.applicationStatus || undefined,
      keyword: query.keyword?.trim() || undefined,
      plannedDepartureFrom: toQueryDateTime(query.plannedDepartureFrom),
      plannedDepartureTo: toQueryDateTime(query.plannedDepartureTo),
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<VehicleApplicationVO>(unwrapResponse<unknown>(response))
}

export async function getApplication(
  id: Id,
  companyId: Id
): Promise<VehicleApplicationDetailVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VehicleApplicationDetailVO>(response)
}

export async function createApplication(payload: VehicleApplicationUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateApplication(
  id: Id,
  payload: VehicleApplicationUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function submitApplication(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/submit`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function reviewApplication(
  id: Id,
  payload: VehicleApplicationReviewPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/review`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      reviewResult: payload.reviewResult,
      reviewComment: trimOrNull(payload.reviewComment)
    },
    headers: idempotentHeaders()
  })
}

export async function withdrawApplication(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/withdraw`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function cancelApplication(
  id: Id,
  payload: VehicleApplicationCancelPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: { reason: trimOrNull(payload.reason) },
    headers: idempotentHeaders()
  })
}
