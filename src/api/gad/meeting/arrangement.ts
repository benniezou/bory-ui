import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  MeetingArrangementActionPayload,
  MeetingArrangementQuery,
  MeetingArrangementRoomPayload,
  MeetingArrangementUpsertPayload,
  MeetingArrangementVO
} from '@/types/gad/meeting/arrangement'

/**
 * GAD-04 会议安排 API（`/gad/meeting/arrangement`）。
 *
 * - 列表 `GET /list`、详情 `GET /{id}?companyId=`、新增 `POST`、编辑 `PUT /{id}`（仅 PENDING，rooms 非空整单替换）；
 * - 状态动作：`POST /{id}/confirm`（PENDING）、`POST /{id}/reject`（PENDING），可带意见与附件关系ID；
 * - 所有写接口要求 Idempotency-Key，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/meeting/arrangement'

const ARRANGEMENT_TYPES: string[] = ['APPLICATION', 'BOOKING', 'ADJUSTMENT']

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，会议安排必须按公司操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-mtg-arrangement-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function buildRoomBody(item: MeetingArrangementRoomPayload): Record<string, unknown> {
  const roomId = requireDigitId(idOrNull(item.roomId), '会议室ID')
  if (roomId === null) {
    throw new Error('安排会议室明细的会议室ID必填')
  }
  const layoutId = requireDigitId(idOrNull(item.layoutId), '布局ID')
  const startAt = trimOrNull(item.startAt)
  const endAt = trimOrNull(item.endAt)
  if (startAt === null || endAt === null) {
    throw new Error('安排会议室使用开始时间与结束时间均必填')
  }
  if (startAt >= endAt) {
    throw new Error('安排会议室使用开始时间必须早于结束时间')
  }
  return { roomId, layoutId, startAt, endAt }
}

function buildUpsertBody(payload: MeetingArrangementUpsertPayload): Record<string, unknown> {
  if (!ARRANGEMENT_TYPES.includes(payload.arrangementType)) {
    throw new Error(`安排类型不正确：${payload.arrangementType}`)
  }
  const applicationId = requireDigitId(idOrNull(payload.applicationId), '会议申请ID')
  const bookingId = requireDigitId(idOrNull(payload.bookingId), '会议预约ID')
  if (payload.arrangementType === 'APPLICATION') {
    if (applicationId === null) {
      throw new Error('会议安排类型为 APPLICATION 时必须关联会议申请')
    }
    if (bookingId !== null) {
      throw new Error('会议安排类型为 APPLICATION 时不允许关联会议预约')
    }
  } else if (payload.arrangementType === 'BOOKING') {
    if (bookingId === null) {
      throw new Error('会议安排类型为 BOOKING 时必须关联会议预约')
    }
    if (applicationId !== null) {
      throw new Error('会议安排类型为 BOOKING 时不允许关联会议申请')
    }
  } else if ((applicationId === null) === (bookingId === null)) {
    throw new Error('会议安排类型为 ADJUSTMENT 时必须且仅能关联一个来源单据')
  }
  const remark = limitedOrNull(trimOrNull(payload.remark), 1000, '安排说明')
  const roomItems = payload.rooms ?? []
  if (roomItems.length === 0) {
    throw new Error('安排会议室明细不能为空')
  }
  const seen = new Set<string>()
  const rooms = roomItems.map((item: MeetingArrangementRoomPayload, index: number) => {
    const body = buildRoomBody(item)
    const duplicateKey = `${String(body.roomId)}|${String(body.startAt)}`
    if (seen.has(duplicateKey)) {
      throw new Error(`同一会议室内存在重复时段的安排明细（第 ${index + 1} 条）`)
    }
    seen.add(duplicateKey)
    return body
  })
  return {
    companyId: requireCompany(payload.companyId),
    arrangementType: payload.arrangementType,
    applicationId,
    bookingId,
    remark,
    rooms
  }
}

function buildActionBody(payload: MeetingArrangementActionPayload): Record<string, unknown> {
  const reason = limitedOrNull(trimOrNull(payload.reason), 1000, '确认/驳回意见')
  const changeReason = limitedOrNull(trimOrNull(payload.changeReason), 1000, '确认/驳回意见') ?? reason
  const remark = limitedOrNull(trimOrNull(payload.remark), 1000, '备注')
  const attachmentRelationId = requireDigitId(idOrNull(payload.attachmentRelationId), '审核附件关系ID')
  return { reason, changeReason, remark, attachmentRelationId }
}

export async function listMeetingArrangements(
  query: MeetingArrangementQuery
): Promise<PageResult<MeetingArrangementVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      arrangementType: query.arrangementType || undefined,
      confirmStatus: query.confirmStatus || undefined,
      applicationId: query.applicationId?.trim() || undefined,
      bookingId: query.bookingId?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<MeetingArrangementVO>(unwrapResponse<unknown>(response))
}

export async function getMeetingArrangement(id: Id, companyId: Id): Promise<MeetingArrangementVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<MeetingArrangementVO>(response)
}

export async function createMeetingArrangement(
  payload: MeetingArrangementUpsertPayload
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

export async function updateMeetingArrangement(
  id: Id,
  payload: MeetingArrangementUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function confirmMeetingArrangement(
  id: Id,
  payload: MeetingArrangementActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: buildActionBody(payload),
    headers: idempotentHeaders()
  })
}

export async function rejectMeetingArrangement(
  id: Id,
  payload: MeetingArrangementActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/reject`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: buildActionBody(payload),
    headers: idempotentHeaders()
  })
}
