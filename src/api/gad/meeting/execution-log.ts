import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ExecutionLogQuery,
  ExecutionLogVO,
  MeetingExecutionActionPayload
} from '@/types/gad/meeting/execution-log'

/**
 * GAD-04 会议管理 - 会议执行日志 API（`MeetingExecutionLogController`，基路径 `/gad/meeting/execution-log`）。
 *
 * - 列表分页 `GET /list`、详情 `GET /{id}?companyId=`；
 * - 执行动作按会议ID发起：POST `/{meetingId}/start|pause|resume|end|postpone|cancel|extend|exception|record`，
 *   路径参数为正式会议ID（非日志ID），返回新生成的日志ID字符串；
 * - 所有写接口要求 Idempotency-Key，每次请求生成新 UUID；动作接口 companyId 同时放查询参数并回填请求体。
 */

const BASE_URL = '/gad/meeting/execution-log'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，会议执行日志必须指定公司ID')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-meeting-exec-log-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function buildActionBody(
  payload: MeetingExecutionActionPayload,
  includeActionType: boolean
): Record<string, unknown> {
  const extensionMinutes =
    payload.extensionMinutes === undefined || payload.extensionMinutes === null
      ? null
      : payload.extensionMinutes
  return {
    companyId: requireCompany(payload.companyId),
    actionType: includeActionType ? trimToNull(payload.actionType) : null,
    actionAt: trimToNull(payload.actionAt),
    reason: trimToNull(payload.reason),
    actualStartAt: trimToNull(payload.actualStartAt),
    actualEndAt: trimToNull(payload.actualEndAt),
    extensionMinutes
  }
}

async function postAction(
  meetingId: Id,
  action: string,
  payload: MeetingExecutionActionPayload,
  includeActionType = false
): Promise<string> {
  const response = await request({
    url: `${BASE_URL}/${idPath(meetingId)}/${action}`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: buildActionBody(payload, includeActionType),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function listExecutionLogs(
  query: ExecutionLogQuery
): Promise<PageResult<ExecutionLogVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      meetingId: optionalId(query.meetingId),
      actionType: query.actionType?.trim() || undefined,
      operatorId: optionalId(query.operatorId),
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<ExecutionLogVO>(unwrapResponse<unknown>(response))
}

export async function getExecutionLog(id: Id, companyId: Id): Promise<ExecutionLogVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ExecutionLogVO>(response)
}

export async function startMeetingExecution(
  meetingId: Id,
  payload: MeetingExecutionActionPayload
): Promise<string> {
  return postAction(meetingId, 'start', payload)
}

export async function pauseMeetingExecution(
  meetingId: Id,
  payload: MeetingExecutionActionPayload
): Promise<string> {
  return postAction(meetingId, 'pause', payload)
}

export async function resumeMeetingExecution(
  meetingId: Id,
  payload: MeetingExecutionActionPayload
): Promise<string> {
  return postAction(meetingId, 'resume', payload)
}

export async function endMeetingExecution(
  meetingId: Id,
  payload: MeetingExecutionActionPayload
): Promise<string> {
  return postAction(meetingId, 'end', payload)
}

export async function postponeMeetingExecution(
  meetingId: Id,
  payload: MeetingExecutionActionPayload
): Promise<string> {
  return postAction(meetingId, 'postpone', payload)
}

export async function cancelMeetingExecution(
  meetingId: Id,
  payload: MeetingExecutionActionPayload
): Promise<string> {
  return postAction(meetingId, 'cancel', payload)
}

export async function extendMeetingExecution(
  meetingId: Id,
  payload: MeetingExecutionActionPayload
): Promise<string> {
  return postAction(meetingId, 'extend', payload)
}

export async function recordMeetingException(
  meetingId: Id,
  payload: MeetingExecutionActionPayload
): Promise<string> {
  return postAction(meetingId, 'exception', payload)
}

export async function recordMeetingExecutionLog(
  meetingId: Id,
  payload: MeetingExecutionActionPayload
): Promise<string> {
  return postAction(meetingId, 'record', payload, true)
}
