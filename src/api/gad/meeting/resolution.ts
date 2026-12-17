import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  MeetingResolutionActionPayload,
  MeetingResolutionCompletePayload,
  MeetingResolutionQuery,
  MeetingResolutionTrackPayload,
  MeetingResolutionTrackingVO,
  MeetingResolutionUpsertPayload,
  MeetingResolutionVO
} from '@/types/gad/meeting/resolution'

/**
 * GAD-04 会议管理 - 会议决议事项 API（`MeetingResolutionController`，基路径 `/gad/meeting/resolution`）。
 *
 * - 列表分页 `GET /list`、详情 `GET /{id}?companyId=`、跟踪历史 `GET /{id}/tracking?companyId=`（非分页全量）；
 * - 新增 `POST /`、编辑 `PUT /{id}`（companyId 在请求体）；
 * - 进度跟踪 `POST /{id}/track`、完成确认 `POST /{id}/complete`、标记逾期 `POST /{id}/overdue`、
 *   取消 `POST /{id}/cancel`（companyId 放查询参数，请求体仅携带各自业务字段）；
 * - 所有写接口要求 Idempotency-Key；决议编号由后端自动发号，不提交 resolutionNo。
 */

const BASE_URL = '/gad/meeting/resolution'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，会议决议事项必须指定公司ID')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-meeting-resolution-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function buildUpsertBody(payload: MeetingResolutionUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(payload.companyId),
    meetingId: idOrNull(payload.meetingId),
    minutesId: idOrNull(payload.minutesId),
    resolutionTitle: trimToNull(payload.resolutionTitle),
    resolutionContent: trimToNull(payload.resolutionContent),
    responsibleEmployeeId: idOrNull(payload.responsibleEmployeeId),
    responsibleDeptId: idOrNull(payload.responsibleDeptId),
    plannedStartDate: trimToNull(payload.plannedStartDate),
    dueDate: trimToNull(payload.dueDate),
    priority: trimToNull(payload.priority)
  }
}

export async function listMeetingResolutions(
  query: MeetingResolutionQuery
): Promise<PageResult<MeetingResolutionVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      meetingId: optionalId(query.meetingId),
      status: query.status?.trim() || undefined,
      priority: query.priority?.trim() || undefined,
      responsibleEmployeeId: optionalId(query.responsibleEmployeeId),
      responsibleDeptId: optionalId(query.responsibleDeptId),
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<MeetingResolutionVO>(unwrapResponse<unknown>(response))
}

export async function getMeetingResolution(id: Id, companyId: Id): Promise<MeetingResolutionVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<MeetingResolutionVO>(response)
}

export async function listMeetingResolutionTracking(
  id: Id,
  companyId: Id
): Promise<MeetingResolutionTrackingVO[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/tracking`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return normalizeRows<MeetingResolutionTrackingVO>(unwrapResponse<unknown>(response))
}

export async function createMeetingResolution(
  payload: MeetingResolutionUpsertPayload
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

export async function updateMeetingResolution(
  id: Id,
  payload: MeetingResolutionUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function trackMeetingResolution(
  id: Id,
  payload: MeetingResolutionTrackPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/track`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      progressPercent: payload.progressPercent,
      progressNote: trimToNull(payload.progressNote),
      issueDescription: trimToNull(payload.issueDescription),
      nextAction: trimToNull(payload.nextAction)
    },
    headers: idempotentHeaders()
  })
}

export async function completeMeetingResolution(
  id: Id,
  payload: MeetingResolutionCompletePayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/complete`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      completionNote: trimToNull(payload.completionNote)
    },
    headers: idempotentHeaders()
  })
}

export async function markOverdueMeetingResolution(
  id: Id,
  payload: MeetingResolutionActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/overdue`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      reason: trimToNull(payload.reason)
    },
    headers: idempotentHeaders()
  })
}

export async function cancelMeetingResolution(
  id: Id,
  payload: MeetingResolutionActionPayload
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
