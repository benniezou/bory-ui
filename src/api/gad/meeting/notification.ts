import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  MeetingNotificationActionPayload,
  MeetingNotificationCreatePayload,
  MeetingNotificationQuery,
  MeetingNotificationVO
} from '@/types/gad/meeting/notification'

/**
 * GAD-04 会议管理 - 会议通知记录 API（`MeetingNotificationController`，基路径 `/gad/meeting/notification`）。
 *
 * - 列表分页 `GET /list`、详情 `GET /{id}?companyId=`；
 * - 新增 `POST /`、标记已发送 `POST /{id}/send`、标记失败 `POST /{id}/fail`、取消 `POST /{id}/cancel`；
 * - 动作接口 companyId 放查询参数，仅维护通知状态不执行真实发送；所有写接口要求 Idempotency-Key。
 */

const BASE_URL = '/gad/meeting/notification'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，会议通知必须指定公司ID')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-meeting-notification-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

export async function listMeetingNotifications(
  query: MeetingNotificationQuery
): Promise<PageResult<MeetingNotificationVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      meetingId: optionalId(query.meetingId),
      recipientType: query.recipientType?.trim() || undefined,
      notificationType: query.notificationType?.trim() || undefined,
      channel: query.channel?.trim() || undefined,
      sendStatus: query.sendStatus?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<MeetingNotificationVO>(unwrapResponse<unknown>(response))
}

export async function getMeetingNotification(
  id: Id,
  companyId: Id
): Promise<MeetingNotificationVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<MeetingNotificationVO>(response)
}

export async function createMeetingNotification(
  payload: MeetingNotificationCreatePayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      companyId: requireCompany(payload.companyId),
      meetingId: idOrNull(payload.meetingId),
      attendeeId: idOrNull(payload.attendeeId),
      recipientType: payload.recipientType?.trim() || null,
      recipientId: idOrNull(payload.recipientId),
      recipientName: trimToNull(payload.recipientName),
      notificationType: payload.notificationType?.trim() || null,
      channel: payload.channel?.trim() || null,
      contentSnapshot: trimToNull(payload.contentSnapshot)
    },
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function markMeetingNotificationSent(
  id: Id,
  payload: MeetingNotificationActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/send`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: { reason: trimToNull(payload.reason) },
    headers: idempotentHeaders()
  })
}

export async function markMeetingNotificationFailed(
  id: Id,
  payload: MeetingNotificationActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/fail`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: { failureReason: trimToNull(payload.failureReason) },
    headers: idempotentHeaders()
  })
}

export async function cancelMeetingNotification(
  id: Id,
  payload: MeetingNotificationActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: { reason: trimToNull(payload.reason) },
    headers: idempotentHeaders()
  })
}
