import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  RoomCalendarQuery,
  RoomCalendarUpsertPayload,
  RoomCalendarVO
} from '@/types/gad/meeting/room-calendar'

/**
 * GAD-04 会议室日历 API（`/gad/meeting/room-calendar`）。
 *
 * - 列表 `GET /list`、新增 `POST`、编辑 `PUT /{id}`、删除 `DELETE /{id}?companyId=`；
 * - OPEN 必须成对提交起止时间且开始早于结束，CLOSED 不允许携带起止时间；
 * - 所有写接口要求 Idempotency-Key，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/meeting/room-calendar'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，会议室日历必须按公司操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-mtg-cal-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function trimOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function buildUpsertBody(payload: RoomCalendarUpsertPayload): Record<string, unknown> {
  const closed = payload.calendarType === 'CLOSED'
  return {
    companyId: requireCompany(payload.companyId),
    roomId: String(payload.roomId).trim(),
    calendarDate: String(payload.calendarDate).trim(),
    calendarType: payload.calendarType,
    startTime: closed ? null : trimOrNull(payload.startTime),
    endTime: closed ? null : trimOrNull(payload.endTime),
    reason: trimOrNull(payload.reason)
  }
}

export async function listRoomCalendars(query: RoomCalendarQuery): Promise<PageResult<RoomCalendarVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      roomId: query.roomId?.trim() || undefined,
      calendarType: query.calendarType || undefined,
      dateFrom: query.dateFrom || undefined,
      dateTo: query.dateTo || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<RoomCalendarVO>(unwrapResponse<unknown>(response))
}

export async function createRoomCalendar(payload: RoomCalendarUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateRoomCalendar(id: Id, payload: RoomCalendarUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function deleteRoomCalendar(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'delete',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}
