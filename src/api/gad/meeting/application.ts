import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  MeetingApplicationActionPayload,
  MeetingApplicationQuery,
  MeetingApplicationReviewPayload,
  MeetingApplicationRoomPayload,
  MeetingApplicationUpsertPayload,
  MeetingApplicationVO
} from '@/types/gad/meeting/application'

/**
 * GAD-04 会议申请 API（`/gad/meeting/application`）。
 *
 * - 列表 `GET /list`、详情 `GET /{id}?companyId=`、新增 `POST`、编辑 `PUT /{id}`（仅 DRAFT/RETURNED，rooms 整单替换）；
 * - 状态动作：`POST /{id}/submit`（无请求体）、`POST /{id}/review`（APPROVED/REJECTED/RETURNED）、
 *   `POST /{id}/arrange`（APPROVED）、`POST /{id}/cancel`（DRAFT/SUBMITTED/APPROVED）；
 * - 所有写接口要求 Idempotency-Key，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/meeting/application'

const MEETING_TYPES: string[] = ['DAILY', 'MANAGEMENT', 'PROJECT', 'SPECIAL', 'TRAINING', 'OTHER']
const MEETING_MODES: string[] = ['ONLINE', 'OFFLINE', 'HYBRID']
const LAYOUT_TYPES: string[] = ['THEATER', 'CLASSROOM', 'U_SHAPE', 'BOARDROOM', 'ROUND', 'OTHER']
const REVIEW_RESULTS: string[] = ['APPROVED', 'REJECTED', 'RETURNED']

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，会议申请必须按公司操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-mtg-application-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function optionalPositiveInt(value: number | null | undefined, label: string): number | null {
  if (value === null || value === undefined) return null
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${label}必须为正整数`)
  }
  return value
}

function buildRoomBody(
  item: MeetingApplicationRoomPayload,
  expectedStart: string,
  expectedEnd: string
): Record<string, unknown> {
  const roomId = requireDigitId(idOrNull(item.roomId), '会议室ID')
  const locationId = requireDigitId(idOrNull(item.locationId), '地点ID')
  const requiredCapacity = optionalPositiveInt(item.requiredCapacity, '所需容量')
  const requiredLayout = trimOrNull(item.requiredLayout)
  if (requiredLayout !== null && !LAYOUT_TYPES.includes(requiredLayout)) {
    throw new Error(`期望布局不正确：${requiredLayout}`)
  }
  const requiredEquipment = jsonOrNull(item.requiredEquipment, '所需设备', 4000)
  const startAt = trimOrNull(item.startAt)
  const endAt = trimOrNull(item.endAt)
  const effectiveStart = startAt ?? expectedStart
  const effectiveEnd = endAt ?? expectedEnd
  if (effectiveStart >= effectiveEnd) {
    throw new Error('会议室需求开始时间必须早于结束时间')
  }
  if (effectiveStart < expectedStart || effectiveEnd > expectedEnd) {
    throw new Error('会议室需求时间必须在会议预计时间范围内')
  }
  const remark = limitedOrNull(trimOrNull(item.remark), 500, '会议室需求备注')
  return {
    roomId,
    locationId,
    requiredCapacity,
    requiredLayout,
    requiredEquipment,
    startAt,
    endAt,
    remark
  }
}

function buildUpsertBody(payload: MeetingApplicationUpsertPayload): Record<string, unknown> {
  const meetingSubject = limitedOrNull(trimOrNull(payload.meetingSubject), 255, '会议主题')
  if (meetingSubject === null) {
    throw new Error('会议主题不能为空')
  }
  if (!MEETING_TYPES.includes(payload.meetingType)) {
    throw new Error(`会议类型不正确：${payload.meetingType}`)
  }
  const meetingMode = trimOrNull(payload.meetingMode) ?? 'OFFLINE'
  if (!MEETING_MODES.includes(meetingMode)) {
    throw new Error(`会议方式不正确：${meetingMode}`)
  }
  const expectedStartAt = trimOrNull(payload.expectedStartAt)
  const expectedEndAt = trimOrNull(payload.expectedEndAt)
  if (expectedStartAt === null || expectedEndAt === null) {
    throw new Error('预计开始时间与预计结束时间均必填')
  }
  if (expectedStartAt >= expectedEndAt) {
    throw new Error('预计开始时间必须早于预计结束时间')
  }
  const organizerDeptId = requireDigitId(idOrNull(payload.organizerDeptId), '发起部门ID')
  const expectedAttendeeCount = optionalPositiveInt(payload.expectedAttendeeCount, '预计参会人数')
  const meetingPurpose = limitedOrNull(trimOrNull(payload.meetingPurpose), 4000, '会议目的')
  const agenda = jsonOrNull(payload.agenda, '会议议程', 4000)
  const onlinePlatform = limitedOrNull(trimOrNull(payload.onlinePlatform), 128, '线上平台')
  const onlineMeetingUrl = limitedOrNull(trimOrNull(payload.onlineMeetingUrl), 1000, '线上会议链接')
  const rooms = (payload.rooms ?? []).map((item: MeetingApplicationRoomPayload) =>
    buildRoomBody(item, expectedStartAt, expectedEndAt)
  )
  return {
    companyId: requireCompany(payload.companyId),
    meetingSubject,
    meetingType: payload.meetingType,
    meetingMode,
    organizerDeptId,
    expectedStartAt,
    expectedEndAt,
    expectedAttendeeCount,
    meetingPurpose,
    agenda,
    onlinePlatform,
    onlineMeetingUrl,
    rooms
  }
}

function buildActionBody(payload: MeetingApplicationActionPayload): Record<string, unknown> {
  const reason = limitedOrNull(trimOrNull(payload.reason), 1000, '原因说明')
  const changeReason = limitedOrNull(trimOrNull(payload.changeReason), 1000, '原因说明') ?? reason
  const remark = limitedOrNull(trimOrNull(payload.remark), 1000, '备注')
  return { reason, changeReason, remark }
}

export async function listMeetingApplications(
  query: MeetingApplicationQuery
): Promise<PageResult<MeetingApplicationVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      meetingType: query.meetingType || undefined,
      meetingMode: query.meetingMode || undefined,
      status: query.status || undefined,
      organizerId: query.organizerId?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<MeetingApplicationVO>(unwrapResponse<unknown>(response))
}

export async function getMeetingApplication(id: Id, companyId: Id): Promise<MeetingApplicationVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<MeetingApplicationVO>(response)
}

export async function createMeetingApplication(
  payload: MeetingApplicationUpsertPayload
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

export async function updateMeetingApplication(
  id: Id,
  payload: MeetingApplicationUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function submitMeetingApplication(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/submit`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function reviewMeetingApplication(
  id: Id,
  payload: MeetingApplicationReviewPayload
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

export async function arrangeMeetingApplication(
  id: Id,
  payload: MeetingApplicationActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/arrange`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: buildActionBody(payload),
    headers: idempotentHeaders()
  })
}

export async function cancelMeetingApplication(
  id: Id,
  payload: MeetingApplicationActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: buildActionBody(payload),
    headers: idempotentHeaders()
  })
}
