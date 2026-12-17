import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  RoomResourceQuery,
  RoomResourceStatusPayload,
  RoomResourceUpsertPayload,
  RoomResourceVO
} from '@/types/gad/meeting/room-resource'

/**
 * GAD-04 会议室资源 API（`/gad/meeting/room-resource`）。
 *
 * - 列表 `GET /list`、详情 `GET /{id}?companyId=`、新增 `POST`、编辑 `PUT /{id}`；
 * - 状态变更 `POST /{id}/status?companyId=`（ACTIVE/DISABLED 互转）；
 * - 同会议室同办公资源唯一、数量必须大于 0、有效区间开始不得晚于结束；
 * - 所有写接口要求 Idempotency-Key，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/meeting/room-resource'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，会议室资源必须按公司操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-mtg-res-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function trimOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function buildUpsertBody(payload: RoomResourceUpsertPayload): Record<string, unknown> {
  const roomId = String(payload.roomId ?? '').trim()
  const resourceId = String(payload.resourceId ?? '').trim()
  if (roomId === '') {
    throw new Error('会议室资源必须指定所属会议室')
  }
  if (resourceId === '') {
    throw new Error('会议室资源必须指定办公资源ID')
  }
  if (!Number.isFinite(payload.quantity) || payload.quantity <= 0) {
    throw new Error('资源数量必须大于 0')
  }
  const validFrom = trimOrNull(payload.validFrom)
  const validTo = trimOrNull(payload.validTo)
  if (validFrom !== null && validTo !== null && validFrom > validTo) {
    throw new Error('有效期开始时间不能晚于结束时间')
  }
  return {
    companyId: requireCompany(payload.companyId),
    roomId,
    resourceId,
    resourceRole: payload.resourceRole,
    quantity: payload.quantity,
    isRequired: payload.isRequired ?? 0,
    isPermanent: payload.isPermanent ?? 1,
    validFrom,
    validTo,
    remark: trimOrNull(payload.remark)
  }
}

export async function listRoomResources(
  query: RoomResourceQuery
): Promise<PageResult<RoomResourceVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      roomId: query.roomId?.trim() || undefined,
      resourceId: query.resourceId?.trim() || undefined,
      resourceRole: query.resourceRole || undefined,
      status: query.status || undefined,
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<RoomResourceVO>(unwrapResponse<unknown>(response))
}

export async function getRoomResource(id: Id, companyId: Id): Promise<RoomResourceVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<RoomResourceVO>(response)
}

export async function createRoomResource(payload: RoomResourceUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateRoomResource(id: Id, payload: RoomResourceUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function changeRoomResourceStatus(
  id: Id,
  payload: RoomResourceStatusPayload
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
