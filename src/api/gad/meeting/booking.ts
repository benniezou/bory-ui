import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  MeetingBookingActionPayload,
  MeetingBookingQuery,
  MeetingBookingReviewPayload,
  MeetingBookingRoomPayload,
  MeetingBookingUpsertPayload,
  MeetingBookingVO
} from '@/types/gad/meeting/booking'

/**
 * GAD-04 会议预约 API（`/gad/meeting/booking`）。
 *
 * - 列表 `GET /list`、详情 `GET /{id}?companyId=`、新增 `POST`、编辑 `PUT /{id}`（仅 DRAFT，rooms 非空整单替换）；
 * - 状态动作：`POST /{id}/submit`（无请求体）、`POST /{id}/review`（APPROVED/REJECTED/RETURNED）、
 *   `POST /{id}/cancel`（取消原因必填）、`POST /{id}/complete`（CONFIRMED）；
 * - 所有写接口要求 Idempotency-Key，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/meeting/booking'

const BOOKING_TYPES: string[] = ['FIXED', 'TEMPORARY']
const MEETING_TYPES: string[] = ['DAILY', 'MANAGEMENT', 'PROJECT', 'SPECIAL', 'TRAINING', 'OTHER']
const MEETING_MODES: string[] = ['ONLINE', 'OFFLINE', 'HYBRID']
const RECURRENCE_TYPES: string[] = ['NONE', 'DAILY', 'WEEKLY', 'MONTHLY']
const REVIEW_RESULTS: string[] = ['APPROVED', 'REJECTED', 'RETURNED']

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，会议预约必须按公司操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-mtg-booking-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function requireDigitId(value: string | null, label: string): string | null {
  if (value === null) return null
  if (!/^\d+$/.test(value)) {
    throw new Error(`${label}必须为数字ID`)
  }
  return value
}

function limitedOrNull(value: string | null, maxLength: number, label: string): string | null {
  if (value === null) return null
  if (value.length > maxLength) {
    throw new Error(`${label}不能超过 ${maxLength} 个字符`)
  }
  return value
}

function jsonOrNull(value: string | null | undefined, label: string, maxLength: number): string | null {
  const text = trimOrNull(value)
  if (text === null) return null
  if (text.length > maxLength) {
    throw new Error(`${label}不能超过 ${maxLength} 个字符`)
  }
  try {
    const parsed: unknown = JSON.parse(text)
    if (parsed === null || typeof parsed !== 'object') {
      throw new Error('not object')
    }
  } catch {
    throw new Error(`${label}必须为合法的 JSON 对象或数组文本`)
  }
  return text
}

function requireJson(value: string | null | undefined, label: string, maxLength: number): string {
  const text = jsonOrNull(value, label, maxLength)
  if (text === null) {
    throw new Error(`周期预约时${label}必填`)
  }
  return text
}

function optionalPositiveInt(value: number | null | undefined, label: string): number | null {
  if (value === null || value === undefined) return null
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${label}必须为正整数`)
  }
  return value
}

function buildRoomBody(
  item: MeetingBookingRoomPayload,
  bookingStart: string,
  bookingEnd: string
): { body: Record<string, unknown>; duplicateKey: string } {
  const roomId = requireDigitId(idOrNull(item.roomId), '会议室ID')
  if (roomId === null) {
    throw new Error('预约会议室明细的会议室ID必填')
  }
  const layoutId = requireDigitId(idOrNull(item.layoutId), '布局ID')
  const expectedCapacity = optionalPositiveInt(item.expectedCapacity, '会议室预计容量')
  const startAt = trimOrNull(item.startAt)
  const endAt = trimOrNull(item.endAt)
  const effectiveStart = startAt ?? bookingStart
  const effectiveEnd = endAt ?? bookingEnd
  if (effectiveStart >= effectiveEnd) {
    throw new Error('会议室使用开始时间必须早于结束时间')
  }
  if (effectiveStart < bookingStart || effectiveEnd > bookingEnd) {
    throw new Error('会议室使用时间必须在会议预约时间范围内')
  }
  return {
    body: {
      roomId,
      layoutId,
      expectedCapacity,
      startAt,
      endAt
    },
    duplicateKey: `${roomId}|${effectiveStart}`
  }
}

function buildUpsertBody(payload: MeetingBookingUpsertPayload): Record<string, unknown> {
  if (!BOOKING_TYPES.includes(payload.bookingType)) {
    throw new Error(`预约类型不正确：${payload.bookingType}`)
  }
  const applicantDeptId = requireDigitId(idOrNull(payload.applicantDeptId), '申请部门ID')
  const meetingSubject = limitedOrNull(trimOrNull(payload.meetingSubject), 255, '会议主题')
  if (meetingSubject === null) {
    throw new Error('会议主题不能为空')
  }
  const meetingType = trimOrNull(payload.meetingType)
  if (meetingType !== null && !MEETING_TYPES.includes(meetingType)) {
    throw new Error(`会议类型不正确：${meetingType}`)
  }
  const meetingMode = trimOrNull(payload.meetingMode) ?? 'OFFLINE'
  if (!MEETING_MODES.includes(meetingMode)) {
    throw new Error(`会议方式不正确：${meetingMode}`)
  }
  const expectedAttendeeCount = optionalPositiveInt(payload.expectedAttendeeCount, '预计参会人数')
  const startAt = trimOrNull(payload.startAt)
  const endAt = trimOrNull(payload.endAt)
  if (startAt === null || endAt === null) {
    throw new Error('预约开始时间与预约结束时间均必填')
  }
  if (startAt >= endAt) {
    throw new Error('预约开始时间必须早于预约结束时间')
  }
  const recurrenceType = trimOrNull(payload.recurrenceType) ?? 'NONE'
  if (!RECURRENCE_TYPES.includes(recurrenceType)) {
    throw new Error(`重复类型不正确：${recurrenceType}`)
  }
  const recurrenceConfig =
    recurrenceType === 'NONE'
      ? jsonOrNull(payload.recurrenceConfig, '重复规则配置', 4000)
      : requireJson(payload.recurrenceConfig, '重复规则配置', 4000)
  const roomItems = payload.rooms ?? []
  if (roomItems.length === 0) {
    throw new Error('预约会议室明细不能为空')
  }
  const seen = new Set<string>()
  const rooms = roomItems.map((item: MeetingBookingRoomPayload, index: number) => {
    const built = buildRoomBody(item, startAt, endAt)
    if (seen.has(built.duplicateKey)) {
      throw new Error(`同一会议室内存在重复时段的预约明细（第 ${index + 1} 条）`)
    }
    seen.add(built.duplicateKey)
    return built.body
  })
  return {
    companyId: requireCompany(payload.companyId),
    bookingType: payload.bookingType,
    applicantDeptId,
    meetingSubject,
    meetingType,
    meetingMode,
    expectedAttendeeCount,
    startAt,
    endAt,
    recurrenceType,
    recurrenceConfig,
    rooms
  }
}

function buildActionBody(
  payload: MeetingBookingActionPayload,
  reasonRequired: boolean
): Record<string, unknown> {
  const rawReason = trimOrNull(payload.reason) ?? trimOrNull(payload.changeReason)
  if (reasonRequired && rawReason === null) {
    throw new Error('取消原因不能为空')
  }
  const reason = limitedOrNull(rawReason, 1000, '原因说明')
  const changeReason = limitedOrNull(trimOrNull(payload.changeReason), 1000, '原因说明') ?? reason
  return { reason, changeReason }
}

export async function listMeetingBookings(
  query: MeetingBookingQuery
): Promise<PageResult<MeetingBookingVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      bookingType: query.bookingType || undefined,
      status: query.status || undefined,
      meetingMode: query.meetingMode || undefined,
      applicantId: query.applicantId?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<MeetingBookingVO>(unwrapResponse<unknown>(response))
}

export async function getMeetingBooking(id: Id, companyId: Id): Promise<MeetingBookingVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<MeetingBookingVO>(response)
}

export async function createMeetingBooking(payload: MeetingBookingUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateMeetingBooking(id: Id, payload: MeetingBookingUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function submitMeetingBooking(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/submit`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function reviewMeetingBooking(
  id: Id,
  payload: MeetingBookingReviewPayload
): Promise<void> {
  if (!REVIEW_RESULTS.includes(payload.reviewResult)) {
    throw new Error(`审核结果不正确：${payload.reviewResult}`)
  }
  const reviewComment = limitedOrNull(trimOrNull(payload.reviewComment), 1000, '审核意见')
  const attachmentRelationId = requireDigitId(idOrNull(payload.attachmentRelationId), '审核附件关系ID')
  await request({
    url: `${BASE_URL}/${idPath(id)}/review`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      reviewResult: payload.reviewResult,
      reviewComment,
      attachmentRelationId
    },
    headers: idempotentHeaders()
  })
}

export async function cancelMeetingBooking(
  id: Id,
  payload: MeetingBookingActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: buildActionBody(payload, true),
    headers: idempotentHeaders()
  })
}

export async function completeMeetingBooking(
  id: Id,
  payload: MeetingBookingActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/complete`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: buildActionBody(payload, false),
    headers: idempotentHeaders()
  })
}
