import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  MeetingInfoActionPayload,
  MeetingInfoQuery,
  MeetingInfoUpsertPayload,
  MeetingInfoVO
} from '@/types/gad/meeting/info'

/**
 * GAD-04 正式会议主档 API（`/gad/meeting/info`）。
 *
 * - 列表 `GET /list`、详情 `GET /{id}?companyId=`、新增 `POST`、编辑 `PUT /{id}`（须带 dataVersion）；
 * - 状态动作：`POST /{id}/ready`、`/postpone`（必填原因）、`/reschedule`（新计划起止时间）、`/cancel`（必填原因），
 *   动作请求均须携带 dataVersion 做 CAS 乐观锁；
 * - 所有写接口要求 Idempotency-Key，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/meeting/info'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，正式会议必须按公司操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-mtg-info-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

/** GET 查询参数中的 LocalDateTime 需使用 ISO 形式（T 分隔）。 */
function toIsoDateTime(value?: string | null): string | undefined {
  const text = trimOrNull(value)
  if (text === null) return undefined
  return text.replace(' ', 'T')
}

function jsonOrNull(value: string | null | undefined, label: string): string | null {
  const text = trimOrNull(value)
  if (text === null) return null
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

function requireDataVersion(dataVersion?: number | null): number {
  if (dataVersion === null || dataVersion === undefined || !Number.isInteger(dataVersion)) {
    throw new Error('缺少数据版本 dataVersion，无法执行状态流转')
  }
  return dataVersion
}

function buildUpsertBody(payload: MeetingInfoUpsertPayload): Record<string, unknown> {
  const subject = payload.meetingSubject.trim()
  if (subject === '') {
    throw new Error('会议主题不能为空')
  }
  const start = trimOrNull(payload.plannedStartAt)
  const end = trimOrNull(payload.plannedEndAt)
  if (start === null || end === null) {
    throw new Error('计划开始时间与计划结束时间均必填')
  }
  if (start >= end) {
    throw new Error('计划开始时间必须早于计划结束时间')
  }
  const organizerId = idOrNull(payload.organizerId)
  if (organizerId === null) {
    throw new Error('会议组织人 organizerId 必填')
  }
  return {
    companyId: requireCompany(payload.companyId),
    applicationId: idOrNull(payload.applicationId),
    bookingId: idOrNull(payload.bookingId),
    arrangementId: idOrNull(payload.arrangementId),
    meetingSubject: subject,
    meetingType: payload.meetingType,
    meetingMode: payload.meetingMode,
    organizerId,
    organizerDeptId: idOrNull(payload.organizerDeptId),
    hostEmployeeId: idOrNull(payload.hostEmployeeId),
    secretaryEmployeeId: idOrNull(payload.secretaryEmployeeId),
    plannedStartAt: start,
    plannedEndAt: end,
    onlinePlatform: trimOrNull(payload.onlinePlatform),
    onlineMeetingUrl: trimOrNull(payload.onlineMeetingUrl),
    meetingPassword: trimOrNull(payload.meetingPassword),
    agenda: jsonOrNull(payload.agenda, '会议议程'),
    attendeeCount: payload.attendeeCount ?? null,
    remark: trimOrNull(payload.remark),
    dataVersion: payload.dataVersion ?? null
  }
}

function buildActionBody(
  payload: MeetingInfoActionPayload,
  reasonRequired: boolean
): Record<string, unknown> {
  const reason = trimOrNull(payload.reason)
  if (reasonRequired && reason === null) {
    throw new Error('必须填写原因说明')
  }
  const changeReason = trimOrNull(payload.changeReason) ?? reason
  return {
    reason,
    changeReason,
    remark: trimOrNull(payload.remark),
    dataVersion: requireDataVersion(payload.dataVersion)
  }
}

export async function listMeetingInfos(query: MeetingInfoQuery): Promise<PageResult<MeetingInfoVO>> {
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
      applicationId: query.applicationId?.trim() || undefined,
      bookingId: query.bookingId?.trim() || undefined,
      arrangementId: query.arrangementId?.trim() || undefined,
      plannedStartFrom: toIsoDateTime(query.plannedStartFrom),
      plannedStartTo: toIsoDateTime(query.plannedStartTo),
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<MeetingInfoVO>(unwrapResponse<unknown>(response))
}

export async function getMeetingInfo(id: Id, companyId: Id): Promise<MeetingInfoVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<MeetingInfoVO>(response)
}

export async function createMeetingInfo(payload: MeetingInfoUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateMeetingInfo(id: Id, payload: MeetingInfoUpsertPayload): Promise<void> {
  if (payload.dataVersion === null || payload.dataVersion === undefined) {
    throw new Error('编辑正式会议必须提供数据版本 dataVersion')
  }
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function markMeetingInfoReady(id: Id, payload: MeetingInfoActionPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/ready`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: buildActionBody(payload, false),
    headers: idempotentHeaders()
  })
}

export async function postponeMeetingInfo(id: Id, payload: MeetingInfoActionPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/postpone`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: buildActionBody(payload, true),
    headers: idempotentHeaders()
  })
}

export async function rescheduleMeetingInfo(id: Id, payload: MeetingInfoActionPayload): Promise<void> {
  const start = trimOrNull(payload.plannedStartAt)
  const end = trimOrNull(payload.plannedEndAt)
  if (start === null || end === null) {
    throw new Error('改期必须填写新的计划开始时间与结束时间')
  }
  if (start >= end) {
    throw new Error('计划开始时间必须早于计划结束时间')
  }
  await request({
    url: `${BASE_URL}/${idPath(id)}/reschedule`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      ...buildActionBody(payload, false),
      plannedStartAt: start,
      plannedEndAt: end
    },
    headers: idempotentHeaders()
  })
}

export async function cancelMeetingInfo(id: Id, payload: MeetingInfoActionPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: buildActionBody(payload, true),
    headers: idempotentHeaders()
  })
}
