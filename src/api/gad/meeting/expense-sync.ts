import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  MeetingExpenseSyncCheckVO,
  MeetingExpenseSyncFailPayload,
  MeetingExpenseSyncLogQuery,
  MeetingExpenseSyncLogVO,
  MeetingExpenseSyncReversePayload,
  MeetingExpenseSyncSuccessPayload,
  MeetingExpenseSyncTriggerPayload
} from '@/types/gad/meeting/expense-sync'

/**
 * GAD-04 会议管理 - 会议费用归集交接 API（`MeetingExpenseSyncController`，基路径 `/gad/meeting/expense-sync`）。
 *
 * - 列表分页 `GET /list`、详情 `GET /{id}?companyId=`、只读对账 `GET /check?companyId=&expenseId=`；
 * - 发起归集 `POST /trigger`（companyId/expenseId 在请求体，返回交接记录ID）；
 * - 重试 `POST /{id}/retry?companyId=`（无请求体）、成功回写 `POST /{id}/success?companyId=`
 *   （targetRecordId 必填 / resultMessage 可选）、失败回写 `POST /{id}/fail?companyId=`（resultMessage 必填）、
 *   冲销 `POST /{id}/reverse?companyId=`（reason 必填）；
 * - 所有写接口要求 Idempotency-Key；交接键 GAD-MEETING-EXPENSE-{expenseId} 由后端生成。
 */

const BASE_URL = '/gad/meeting/expense-sync'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，会议费用归集交接必须指定公司ID')
  }
  return value
}

function requireExpenseId(expenseId?: Id | null): string {
  const value = expenseId === null || expenseId === undefined ? '' : String(expenseId).trim()
  if (value === '') {
    throw new Error('会议费用ID不能为空')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-meeting-expense-sync-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

export async function listMeetingExpenseSyncLogs(
  query: MeetingExpenseSyncLogQuery
): Promise<PageResult<MeetingExpenseSyncLogVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      expenseId: optionalId(query.expenseId),
      syncStatus: query.syncStatus?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<MeetingExpenseSyncLogVO>(unwrapResponse<unknown>(response))
}

export async function getMeetingExpenseSyncLog(
  id: Id,
  companyId: Id
): Promise<MeetingExpenseSyncLogVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<MeetingExpenseSyncLogVO>(response)
}

export async function checkMeetingExpenseSync(
  companyId: Id,
  expenseId: Id
): Promise<MeetingExpenseSyncCheckVO> {
  const response = await request({
    url: `${BASE_URL}/check`,
    method: 'get',
    params: {
      companyId: requireCompany(companyId),
      expenseId: requireExpenseId(expenseId)
    }
  })
  return unwrapResponse<MeetingExpenseSyncCheckVO>(response)
}

export async function triggerMeetingExpenseSync(
  payload: MeetingExpenseSyncTriggerPayload
): Promise<string> {
  const response = await request({
    url: `${BASE_URL}/trigger`,
    method: 'post',
    data: {
      companyId: requireCompany(payload.companyId),
      expenseId: idOrNull(payload.expenseId)
    },
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function retryMeetingExpenseSync(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/retry`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function markMeetingExpenseSyncSuccess(
  id: Id,
  payload: MeetingExpenseSyncSuccessPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/success`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      targetRecordId: idOrNull(payload.targetRecordId),
      resultMessage: trimToNull(payload.resultMessage)
    },
    headers: idempotentHeaders()
  })
}

export async function markMeetingExpenseSyncFailed(
  id: Id,
  payload: MeetingExpenseSyncFailPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/fail`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      resultMessage: trimToNull(payload.resultMessage)
    },
    headers: idempotentHeaders()
  })
}

export async function reverseMeetingExpenseSync(
  id: Id,
  payload: MeetingExpenseSyncReversePayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/reverse`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      reason: trimToNull(payload.reason)
    },
    headers: idempotentHeaders()
  })
}
