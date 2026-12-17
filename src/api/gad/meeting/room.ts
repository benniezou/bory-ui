import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  MeetingRoomQuery,
  MeetingRoomStatusChangePayload,
  MeetingRoomStatusHistoryVO,
  MeetingRoomUpsertPayload,
  MeetingRoomVersionVO,
  MeetingRoomVO
} from '@/types/gad/meeting/room'

/**
 * GAD-04 会议室档案 API（`/gad/meeting/room`）。
 *
 * - 列表 `GET /list`、详情 `GET /{id}?companyId=`；
 * - 新增 `POST` / 编辑 `PUT /{id}` 提交 `MeetingRoomUpsertRequest`（编码由系统发号，编辑须带 versionNo）；
 * - 状态变更 `POST /{id}/status`（至少指定 roomStatus/openStatus 之一并填写变更原因）；
 * - 版本记录 `GET /{id}/versions` 与状态历史 `GET /{id}/status-history`；
 * - 所有写接口要求 Idempotency-Key，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/meeting/room'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，会议室档案必须按公司操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-mtg-room-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function buildUpsertBody(payload: MeetingRoomUpsertPayload): Record<string, unknown> {
  const area = payload.roomArea === null || payload.roomArea === undefined
    ? null
    : String(payload.roomArea).trim()
  return {
    companyId: requireCompany(payload.companyId),
    versionNo: payload.versionNo ?? null,
    roomName: payload.roomName.trim(),
    roomType: payload.roomType,
    locationId: idOrNull(payload.locationId),
    buildingName: trimOrNull(payload.buildingName),
    floorName: trimOrNull(payload.floorName),
    roomArea: area === '' ? null : area,
    capacity: payload.capacity ?? null,
    maxCapacity: payload.maxCapacity ?? null,
    layoutType: payload.layoutType || null,
    managerDeptId: idOrNull(payload.managerDeptId),
    managerEmployeeId: idOrNull(payload.managerEmployeeId),
    description: trimOrNull(payload.description),
    changeReason: trimOrNull(payload.changeReason)
  }
}

export async function listMeetingRooms(
  query: MeetingRoomQuery
): Promise<PageResult<MeetingRoomVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      roomType: query.roomType || undefined,
      openStatus: query.openStatus || undefined,
      roomStatus: query.roomStatus || undefined,
      locationId: query.locationId?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<MeetingRoomVO>(unwrapResponse<unknown>(response))
}

export async function getMeetingRoom(id: Id, companyId: Id): Promise<MeetingRoomVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<MeetingRoomVO>(response)
}

export async function createMeetingRoom(payload: MeetingRoomUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateMeetingRoom(id: Id, payload: MeetingRoomUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function changeMeetingRoomStatus(
  id: Id,
  payload: MeetingRoomStatusChangePayload
): Promise<void> {
  const reason = trimOrNull(payload.reason)
  const changeReason = trimOrNull(payload.changeReason) ?? reason
  await request({
    url: `${BASE_URL}/${idPath(id)}/status`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      versionNo: payload.versionNo ?? null,
      roomStatus: payload.roomStatus || null,
      openStatus: payload.openStatus || null,
      reason,
      changeReason,
      sourceType: trimOrNull(payload.sourceType),
      sourceId: idOrNull(payload.sourceId)
    },
    headers: idempotentHeaders()
  })
}

export async function listMeetingRoomVersions(
  id: Id,
  companyId: Id
): Promise<MeetingRoomVersionVO[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/versions`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return normalizeRows<MeetingRoomVersionVO>(unwrapResponse<unknown>(response))
}

export async function listMeetingRoomStatusHistory(
  id: Id,
  companyId: Id
): Promise<MeetingRoomStatusHistoryVO[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/status-history`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return normalizeRows<MeetingRoomStatusHistoryVO>(unwrapResponse<unknown>(response))
}
