import request from '@/utils/request'
import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  Id,
  MeetingServiceExecutionAcceptPayload,
  MeetingServiceExecutionCompletePayload,
  MeetingServiceExecutionCreatePayload,
  MeetingServiceExecutionQuery,
  MeetingServiceExecutionVO
} from '@/types/gad/meeting/service-execution'

const BASE_URL = '/gad/meeting/service-execution'

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  if (companyId === null || companyId === undefined) {
    throw new Error('缺少公司上下文，无法访问会议服务执行')
  }
  const text = String(companyId).trim()
  if (text === '') {
    throw new Error('缺少公司上下文，无法访问会议服务执行')
  }
  return text
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-meeting-service-execution-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function trimToNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text === '' ? null : text
}

function idOrNull(value?: Id | null): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text === '' ? null : text
}

function decimalOrNull(value?: number | null): number | null {
  if (value === null || value === undefined) return null
  if (Number.isNaN(value)) return null
  return value
}

export async function listMeetingServiceExecutions(
  query: MeetingServiceExecutionQuery
): Promise<PageResult<MeetingServiceExecutionVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      requestId: idOrNull(query.requestId),
      executionNo: trimToNull(query.executionNo),
      executorId: idOrNull(query.executorId),
      acceptanceStatus: trimToNull(query.acceptanceStatus),
      keyword: trimToNull(query.keyword),
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<MeetingServiceExecutionVO>(unwrapResponse<unknown>(response))
}

export async function getMeetingServiceExecution(
  id: Id,
  companyId: Id
): Promise<MeetingServiceExecutionVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<MeetingServiceExecutionVO>(response)
}

export async function createMeetingServiceExecution(
  payload: MeetingServiceExecutionCreatePayload
): Promise<string> {
  const body: Record<string, unknown> = {
    companyId: requireCompany(payload.companyId),
    requestId: idOrNull(payload.requestId),
    executorId: idOrNull(payload.executorId),
    startedAt: trimToNull(payload.startedAt)
  }
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: body,
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function completeMeetingServiceExecution(
  id: Id,
  payload: MeetingServiceExecutionCompletePayload
): Promise<void> {
  const companyId = requireCompany(payload.companyId)
  const body: Record<string, unknown> = {
    companyId,
    completedAt: trimToNull(payload.completedAt),
    executionResult: trimToNull(payload.executionResult),
    actualCost: decimalOrNull(payload.actualCost),
    currencyCode: trimToNull(payload.currencyCode)
  }
  await request({
    url: `${BASE_URL}/${idPath(id)}/complete`,
    method: 'post',
    params: { companyId },
    data: body,
    headers: idempotentHeaders()
  })
}

export async function acceptMeetingServiceExecution(
  id: Id,
  payload: MeetingServiceExecutionAcceptPayload
): Promise<void> {
  const companyId = requireCompany(payload.companyId)
  const body: Record<string, unknown> = {
    companyId,
    acceptanceStatus: trimToNull(payload.acceptanceStatus),
    reason: trimToNull(payload.reason)
  }
  await request({
    url: `${BASE_URL}/${idPath(id)}/accept`,
    method: 'post',
    params: { companyId },
    data: body,
    headers: idempotentHeaders()
  })
}
