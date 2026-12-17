import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  AttendeeAttendanceAction,
  AttendeeRespondAction,
  AttendeeType,
  MeetingAttendeeActionPayload,
  MeetingAttendeeAttendancePayload,
  MeetingAttendeeQuery,
  MeetingAttendeeRespondPayload,
  MeetingAttendeeUpsertPayload,
  MeetingAttendeeVO
} from '@/types/gad/meeting/attendee'

/**
 * GAD-04 会议参会人员 API（`/gad/meeting/attendee`）。
 *
 * - 列表 `GET /list` 必须指定 meetingId；详情 `GET /{id}?companyId=`；
 * - 新增 `POST`、编辑 `PUT /{id}`、移除 `DELETE /{id}?companyId=&reason=`；
 * - 动作：`POST /{id}/invite`、`/respond`（ACCEPT/DECLINE/CANCEL）、`/attendance`（CHECK_IN/LATE/CHECK_OUT/LEAVE/ABSENT）；
 * - 所有写接口要求 Idempotency-Key，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/meeting/attendee'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，参会人员必须按公司操作')
  }
  return value
}

function requireMeetingId(meetingId?: Id | null): string {
  const value = meetingId === null || meetingId === undefined ? '' : String(meetingId).trim()
  if (value === '') {
    throw new Error('必须指定会议ID（meetingId）')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-mtg-att-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function buildUpsertBody(payload: MeetingAttendeeUpsertPayload): Record<string, unknown> {
  const meetingId = requireMeetingId(payload.meetingId)
  const attendeeType: AttendeeType = payload.attendeeType === 'EXTERNAL' ? 'EXTERNAL' : 'INTERNAL'
  const attendeeName = payload.attendeeName.trim()
  if (attendeeName === '') {
    throw new Error('参会人姓名不能为空')
  }
  let employeeId: string | null = null
  let visitorId: string | null = null
  if (attendeeType === 'INTERNAL') {
    employeeId = idOrNull(payload.employeeId)
    if (employeeId === null) {
      throw new Error('内部参会人员必须填写内部员工ID')
    }
  } else {
    visitorId = idOrNull(payload.visitorId)
  }
  return {
    companyId: requireCompany(payload.companyId),
    meetingId,
    attendeeType,
    employeeId,
    visitorId,
    attendeeName,
    deptId: idOrNull(payload.deptId),
    mobile: trimOrNull(payload.mobile),
    email: trimOrNull(payload.email),
    attendeeRole: trimOrNull(payload.attendeeRole),
    isRequired: payload.isRequired ?? null,
    remark: trimOrNull(payload.remark),
    changeReason: trimOrNull(payload.changeReason)
  }
}

function buildActionBody(payload: MeetingAttendeeActionPayload): Record<string, unknown> {
  const reason = trimOrNull(payload.reason)
  const changeReason = trimOrNull(payload.changeReason) ?? reason
  return {
    reason,
    changeReason,
    remark: trimOrNull(payload.remark)
  }
}

export async function listMeetingAttendees(
  query: MeetingAttendeeQuery
): Promise<PageResult<MeetingAttendeeVO>> {
  const companyId = requireCompany(query.companyId)
  const meetingId = requireMeetingId(query.meetingId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      meetingId,
      attendeeType: query.attendeeType || undefined,
      attendeeRole: query.attendeeRole || undefined,
      invitationStatus: query.invitationStatus || undefined,
      attendanceStatus: query.attendanceStatus || undefined,
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<MeetingAttendeeVO>(unwrapResponse<unknown>(response))
}

export async function getMeetingAttendee(id: Id, companyId: Id): Promise<MeetingAttendeeVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<MeetingAttendeeVO>(response)
}

export async function createMeetingAttendee(
  payload: MeetingAttendeeUpsertPayload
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

export async function updateMeetingAttendee(
  id: Id,
  payload: MeetingAttendeeUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function removeMeetingAttendee(
  id: Id,
  companyId: Id,
  reason?: string | null
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'delete',
    params: {
      companyId: requireCompany(companyId),
      reason: trimOrNull(reason) ?? undefined
    },
    headers: idempotentHeaders()
  })
}

export async function inviteMeetingAttendee(
  id: Id,
  payload: MeetingAttendeeActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/invite`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: buildActionBody(payload),
    headers: idempotentHeaders()
  })
}

export async function respondMeetingAttendee(
  id: Id,
  payload: MeetingAttendeeRespondPayload
): Promise<void> {
  const allowed: AttendeeRespondAction[] = ['ACCEPT', 'DECLINE', 'CANCEL']
  if (!allowed.includes(payload.response)) {
    throw new Error('邀请响应仅支持 ACCEPT/DECLINE/CANCEL')
  }
  await request({
    url: `${BASE_URL}/${idPath(id)}/respond`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      ...buildActionBody(payload),
      response: payload.response
    },
    headers: idempotentHeaders()
  })
}

export async function markMeetingAttendeeAttendance(
  id: Id,
  payload: MeetingAttendeeAttendancePayload
): Promise<void> {
  const allowed: AttendeeAttendanceAction[] = ['CHECK_IN', 'LATE', 'CHECK_OUT', 'LEAVE', 'ABSENT']
  if (!allowed.includes(payload.action)) {
    throw new Error('出勤动作仅支持 CHECK_IN/LATE/CHECK_OUT/LEAVE/ABSENT')
  }
  const checkInAt = trimOrNull(payload.checkInAt)
  const checkOutAt = trimOrNull(payload.checkOutAt)
  await request({
    url: `${BASE_URL}/${idPath(id)}/attendance`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      ...buildActionBody(payload),
      action: payload.action,
      checkInAt: payload.action === 'CHECK_IN' || payload.action === 'LATE' ? checkInAt : null,
      checkOutAt: payload.action === 'CHECK_OUT' ? checkOutAt : null
    },
    headers: idempotentHeaders()
  })
}
