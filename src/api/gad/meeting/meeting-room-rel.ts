import request from '@/utils/request'

import { normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type {
  MeetingRoomRelQuery,
  MeetingRoomRelUpsertPayload,
  MeetingRoomRelVO
} from '@/types/gad/meeting/meeting-room-rel'

/**
 * GAD-04 会议会议室关联 API（`/gad/meeting/meeting-room-rel`）。
 *
 * - 列表 `GET /list` 返回全量数组（非分页），查询必须指定 meetingId；
 * - 详情 `GET /{id}?companyId=`、新增 `POST`、编辑 `PUT /{id}`、移除 `DELETE /{id}?companyId=`；
 * - 会议处于 CANCELLED/COMPLETED 时后端拒绝新增/编辑/移除；开始时间必须早于结束时间；
 * - 所有写接口要求 Idempotency-Key，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/meeting/meeting-room-rel'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，会议会议室关联必须按公司操作')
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
  return `gad-mtg-rel-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function buildUpsertBody(payload: MeetingRoomRelUpsertPayload): Record<string, unknown> {
  const meetingId = requireMeetingId(payload.meetingId)
  const roomId = String(payload.roomId ?? '').trim()
  if (roomId === '') {
    throw new Error('必须指定会议室ID（roomId）')
  }
  const startAt = trimOrNull(payload.startAt)
  const endAt = trimOrNull(payload.endAt)
  if (startAt === null || endAt === null) {
    throw new Error('开始时间与结束时间均必填')
  }
  if (startAt >= endAt) {
    throw new Error('开始时间必须早于结束时间')
  }
  return {
    companyId: requireCompany(payload.companyId),
    meetingId,
    roomId,
    layoutId: idOrNull(payload.layoutId),
    usageType: trimOrNull(payload.usageType) ?? 'MAIN',
    startAt,
    endAt
  }
}

export async function listMeetingRoomRels(query: MeetingRoomRelQuery): Promise<MeetingRoomRelVO[]> {
  const companyId = requireCompany(query.companyId)
  const meetingId = requireMeetingId(query.meetingId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      meetingId,
      roomId: query.roomId?.trim() || undefined,
      usageType: query.usageType || undefined
    }
  })
  return normalizeRows<MeetingRoomRelVO>(unwrapResponse<unknown>(response))
}

export async function getMeetingRoomRel(id: Id, companyId: Id): Promise<MeetingRoomRelVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<MeetingRoomRelVO>(response)
}

export async function createMeetingRoomRel(payload: MeetingRoomRelUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateMeetingRoomRel(
  id: Id,
  payload: MeetingRoomRelUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function removeMeetingRoomRel(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'delete',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}
