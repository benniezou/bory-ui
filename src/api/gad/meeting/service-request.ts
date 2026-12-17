import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  MeetingServiceRequestActionPayload,
  MeetingServiceRequestLinePayload,
  MeetingServiceRequestQuery,
  MeetingServiceRequestUpsertPayload,
  MeetingServiceRequestVO
} from '@/types/gad/meeting/service-request'

/**
 * GAD-04 会议管理 - 会议服务申请 API（`MeetingServiceRequestController`，基路径 `/gad/meeting/service-request`）。
 *
 * - 列表分页 `GET /list`、详情 `GET /{id}?companyId=`（详情含明细）；
 * - 新增 `POST /`、编辑 `PUT /{id}`（companyId 在请求体，仅 DRAFT 可编辑且明细整单替换）；
 * - 提交 `POST /{id}/submit?companyId=`（无请求体）；
 * - 确认/驳回/指派/处理/完成/取消 `POST /{id}/confirm|reject|assign|process|complete|cancel?companyId=`
 *   （companyId 放查询参数，请求体携带各自业务字段；驳回/取消原因必填、指派执行责任人必填、完成执行结果必填）；
 * - 所有写接口要求 Idempotency-Key；服务申请单号由后端自动发号，不提交 serviceNo。
 */

const BASE_URL = '/gad/meeting/service-request'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，会议服务申请必须指定公司ID')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-meeting-service-request-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function trimToNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function optionalId(value?: Id | null): string | undefined {
  if (value === null || value === undefined) return undefined
  const text = String(value).trim()
  return text === '' ? undefined : text
}

function idOrNull(value?: Id | null): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text === '' ? null : text
}

function decimalOrNull(value?: number | null): number | null {
  if (value === null || value === undefined) return null
  if (Number.isNaN(value)) return null
  return value
}

function buildLineBody(line: MeetingServiceRequestLinePayload): Record<string, unknown> {
  return {
    lineNo: typeof line.lineNo === 'number' && Number.isInteger(line.lineNo) && line.lineNo > 0
      ? line.lineNo
      : null,
    itemType: trimToNull(line.itemType),
    resourceId: idOrNull(line.resourceId),
    itemName: trimToNull(line.itemName),
    specification: trimToNull(line.specification),
    quantity: decimalOrNull(line.quantity),
    unitCode: trimToNull(line.unitCode),
    estimatedUnitPrice: decimalOrNull(line.estimatedUnitPrice),
    actualAmount: decimalOrNull(line.actualAmount),
    remark: trimToNull(line.remark)
  }
}

function buildUpsertBody(payload: MeetingServiceRequestUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(payload.companyId),
    meetingId: idOrNull(payload.meetingId),
    serviceType: trimToNull(payload.serviceType),
    requestedBy: idOrNull(payload.requestedBy),
    requiredAt: trimToNull(payload.requiredAt),
    serviceLocationId: idOrNull(payload.serviceLocationId),
    serviceDescription: trimToNull(payload.serviceDescription),
    estimatedCost: decimalOrNull(payload.estimatedCost),
    currencyCode: trimToNull(payload.currencyCode),
    lines: (payload.lines ?? []).map((line: MeetingServiceRequestLinePayload) => buildLineBody(line))
  }
}

export async function listMeetingServiceRequests(
  query: MeetingServiceRequestQuery
): Promise<PageResult<MeetingServiceRequestVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      meetingId: optionalId(query.meetingId),
      serviceType: query.serviceType?.trim() || undefined,
      status: query.status?.trim() || undefined,
      requestedBy: optionalId(query.requestedBy),
      assignedTo: optionalId(query.assignedTo),
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<MeetingServiceRequestVO>(unwrapResponse<unknown>(response))
}

export async function getMeetingServiceRequest(
  id: Id,
  companyId: Id
): Promise<MeetingServiceRequestVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<MeetingServiceRequestVO>(response)
}

export async function createMeetingServiceRequest(
  payload: MeetingServiceRequestUpsertPayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateMeetingServiceRequest(
  id: Id,
  payload: MeetingServiceRequestUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function submitMeetingServiceRequest(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/submit`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function confirmMeetingServiceRequest(
  id: Id,
  payload: MeetingServiceRequestActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      reason: trimToNull(payload.reason)
    },
    headers: idempotentHeaders()
  })
}

export async function rejectMeetingServiceRequest(
  id: Id,
  payload: MeetingServiceRequestActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/reject`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      reason: trimToNull(payload.reason)
    },
    headers: idempotentHeaders()
  })
}

export async function assignMeetingServiceRequest(
  id: Id,
  payload: MeetingServiceRequestActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/assign`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      assignedTo: idOrNull(payload.assignedTo),
      reason: trimToNull(payload.reason)
    },
    headers: idempotentHeaders()
  })
}

export async function processMeetingServiceRequest(
  id: Id,
  payload: MeetingServiceRequestActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/process`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      reason: trimToNull(payload.reason)
    },
    headers: idempotentHeaders()
  })
}

export async function completeMeetingServiceRequest(
  id: Id,
  payload: MeetingServiceRequestActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/complete`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      resultDescription: trimToNull(payload.resultDescription)
    },
    headers: idempotentHeaders()
  })
}

export async function cancelMeetingServiceRequest(
  id: Id,
  payload: MeetingServiceRequestActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      reason: trimToNull(payload.reason)
    },
    headers: idempotentHeaders()
  })
}
