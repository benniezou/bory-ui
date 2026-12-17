import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  MeetingMinutesActionPayload,
  MeetingMinutesQuery,
  MeetingMinutesUpsertPayload,
  MeetingMinutesVersionVO,
  MeetingMinutesVO
} from '@/types/gad/meeting/minutes'

/**
 * GAD-04 会议管理 - 会议纪要 API（`MeetingMinutesController`，基路径 `/gad/meeting/minutes`）。
 *
 * - 列表分页 `GET /list`、详情 `GET /{id}?companyId=`、版本历史 `GET /{id}/versions?companyId=&versionNo=`（非分页全量）；
 * - 新增 `POST /`、修订 `PUT /{id}`（companyId 在请求体）、确认 `POST /{id}/confirm`、发布 `POST /{id}/publish`、
 *   归档 `POST /{id}/archive`（动作接口 companyId 放查询参数）；
 * - 所有写接口要求 Idempotency-Key；纪要编号由后端自动发号，不提交 minutesNo。
 */

const BASE_URL = '/gad/meeting/minutes'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，会议纪要必须指定公司ID')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-meeting-minutes-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function buildUpsertBody(payload: MeetingMinutesUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(payload.companyId),
    meetingId: idOrNull(payload.meetingId),
    minutesTitle: trimToNull(payload.minutesTitle),
    minutesContent: payload.minutesContent === undefined ? null : payload.minutesContent,
    recorderId: idOrNull(payload.recorderId),
    recordedAt: trimToNull(payload.recordedAt),
    changeReason: trimToNull(payload.changeReason)
  }
}

function buildActionBody(payload: MeetingMinutesActionPayload): Record<string, unknown> {
  return {
    reason: trimToNull(payload.reason)
  }
}

export async function listMeetingMinutes(
  query: MeetingMinutesQuery
): Promise<PageResult<MeetingMinutesVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      meetingId: optionalId(query.meetingId),
      status: query.status?.trim() || undefined,
      recorderId: optionalId(query.recorderId),
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<MeetingMinutesVO>(unwrapResponse<unknown>(response))
}

export async function getMeetingMinutes(id: Id, companyId: Id): Promise<MeetingMinutesVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<MeetingMinutesVO>(response)
}

export async function listMeetingMinutesVersions(
  id: Id,
  companyId: Id,
  versionNo?: number
): Promise<MeetingMinutesVersionVO[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/versions`,
    method: 'get',
    params: {
      companyId: requireCompany(companyId),
      versionNo: versionNo === undefined || versionNo === null ? undefined : versionNo
    }
  })
  return normalizeRows<MeetingMinutesVersionVO>(unwrapResponse<unknown>(response))
}

export async function createMeetingMinutes(
  payload: MeetingMinutesUpsertPayload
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

export async function updateMeetingMinutes(
  id: Id,
  payload: MeetingMinutesUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function confirmMeetingMinutes(
  id: Id,
  payload: MeetingMinutesActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: buildActionBody(payload),
    headers: idempotentHeaders()
  })
}

export async function publishMeetingMinutes(
  id: Id,
  payload: MeetingMinutesActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/publish`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: buildActionBody(payload),
    headers: idempotentHeaders()
  })
}

export async function archiveMeetingMinutes(
  id: Id,
  payload: MeetingMinutesActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/archive`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: buildActionBody(payload),
    headers: idempotentHeaders()
  })
}
