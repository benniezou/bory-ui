import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  RoomLayoutQuery,
  RoomLayoutStatusPayload,
  RoomLayoutUpsertPayload,
  RoomLayoutVO
} from '@/types/gad/meeting/room-layout'

/**
 * GAD-04 会议室布局 API（`/gad/meeting/room-layout`）。
 *
 * - 列表 `GET /list`、详情 `GET /{id}?companyId=`、新增 `POST`、编辑 `PUT /{id}`；
 * - 状态变更 `POST /{id}/status?companyId=`（ACTIVE/DISABLED 互转，目标状态不得与当前一致）；
 * - 同会议室布局编码唯一、布局配置须为合法 JSON、默认布局互斥由后端校验；
 * - 所有写接口要求 Idempotency-Key，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/meeting/room-layout'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，会议室布局必须按公司操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-mtg-layout-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function trimOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function jsonOrNull(value: string | null | undefined, label: string): string | null {
  const text = trimOrNull(value)
  if (text === null) return null
  try {
    JSON.parse(text)
  } catch {
    throw new Error(`${label}必须为合法的 JSON 文本`)
  }
  return text
}

function buildUpsertBody(payload: RoomLayoutUpsertPayload): Record<string, unknown> {
  const roomId = String(payload.roomId ?? '').trim()
  if (roomId === '') {
    throw new Error('会议室布局必须指定所属会议室')
  }
  if (!Number.isInteger(payload.seatCount) || payload.seatCount < 0) {
    throw new Error('座位数必须为非负整数')
  }
  return {
    companyId: requireCompany(payload.companyId),
    roomId,
    layoutCode: payload.layoutCode.trim(),
    layoutName: payload.layoutName.trim(),
    layoutType: payload.layoutType,
    seatCount: payload.seatCount,
    layoutConfig: jsonOrNull(payload.layoutConfig, '布局配置'),
    isDefault: payload.isDefault ?? 0
  }
}

export async function listRoomLayouts(query: RoomLayoutQuery): Promise<PageResult<RoomLayoutVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      roomId: query.roomId?.trim() || undefined,
      layoutType: query.layoutType || undefined,
      status: query.status || undefined,
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<RoomLayoutVO>(unwrapResponse<unknown>(response))
}

export async function getRoomLayout(id: Id, companyId: Id): Promise<RoomLayoutVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<RoomLayoutVO>(response)
}

export async function createRoomLayout(payload: RoomLayoutUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateRoomLayout(id: Id, payload: RoomLayoutUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function changeRoomLayoutStatus(
  id: Id,
  payload: RoomLayoutStatusPayload
): Promise<void> {
  const reason = trimOrNull(payload.reason)
  await request({
    url: `${BASE_URL}/${idPath(id)}/status`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      targetStatus: payload.targetStatus,
      reason,
      changeReason: reason
    },
    headers: idempotentHeaders()
  })
}
