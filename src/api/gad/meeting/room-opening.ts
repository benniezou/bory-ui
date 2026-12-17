import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  RoomOpeningQuery,
  RoomOpeningUpsertPayload,
  RoomOpeningVO
} from '@/types/gad/meeting/room-opening'

/**
 * GAD-04 会议室开放时间 API（`/gad/meeting/room-opening`）。
 *
 * - 列表 `GET /list`、新增 `POST`、编辑 `PUT /{id}`、删除 `DELETE /{id}?companyId=`；
 * - 同会议室同星期且生效区间重叠的时段不允许交集冲突，开始时间必须早于结束时间；
 * - 所有写接口要求 Idempotency-Key，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/meeting/room-opening'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，会议室开放时间必须按公司操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-mtg-opening-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function trimOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function buildUpsertBody(payload: RoomOpeningUpsertPayload): Record<string, unknown> {
  const roomId = String(payload.roomId ?? '').trim()
  if (roomId === '') {
    throw new Error('开放时间必须指定所属会议室')
  }
  if (!Number.isInteger(payload.weekday) || payload.weekday < 1 || payload.weekday > 7) {
    throw new Error('星期必须在 1 到 7 之间')
  }
  const startTime = trimOrNull(payload.startTime)
  const endTime = trimOrNull(payload.endTime)
  if (startTime === null || endTime === null) {
    throw new Error('开放时间必须填写开始时间与结束时间')
  }
  if (startTime >= endTime) {
    throw new Error('开始时间必须早于结束时间')
  }
  const effectiveFrom = trimOrNull(payload.effectiveFrom)
  const effectiveTo = trimOrNull(payload.effectiveTo)
  if (effectiveFrom !== null && effectiveTo !== null && effectiveFrom > effectiveTo) {
    throw new Error('生效开始日期不能晚于生效结束日期')
  }
  return {
    companyId: requireCompany(payload.companyId),
    roomId,
    weekday: payload.weekday,
    startTime,
    endTime,
    effectiveFrom,
    effectiveTo,
    isOpen: payload.isOpen ?? 1,
    remark: trimOrNull(payload.remark)
  }
}

export async function listRoomOpenings(query: RoomOpeningQuery): Promise<PageResult<RoomOpeningVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      roomId: query.roomId?.trim() || undefined,
      weekday: query.weekday === undefined ? undefined : query.weekday,
      isOpen: query.isOpen === undefined ? undefined : query.isOpen,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<RoomOpeningVO>(unwrapResponse<unknown>(response))
}

export async function createRoomOpening(payload: RoomOpeningUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateRoomOpening(id: Id, payload: RoomOpeningUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function deleteRoomOpening(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'delete',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}
