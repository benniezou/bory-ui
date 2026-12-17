import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ReportScheduleQuery,
  ReportScheduleStatusPayload,
  ReportScheduleUpsertPayload,
  ReportScheduleVO
} from '@/types/gad/report/run-schedule'

/** GAD-11 报表定时运行计划 API（`/gad/report/schedule`），写接口强制携带 Idempotency-Key。 */

const BASE_URL = '/gad/report/schedule'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，报表定时计划必须按公司隔离')
  }
  return value
}

function trimToNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-report-schedule-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function upsertBody(data: ReportScheduleUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    scheduleCode: data.scheduleCode.trim(),
    scheduleName: data.scheduleName.trim(),
    reportId: data.reportId.trim(),
    scheduleType: data.scheduleType,
    scheduleExpression: trimToNull(data.scheduleExpression),
    timezoneCode: trimToNull(data.timezoneCode),
    parameterConfig: trimToNull(data.parameterConfig),
    exportFormat: trimToNull(data.exportFormat),
    nextRunAt: trimToNull(data.nextRunAt),
    reason: trimToNull(data.reason)
  }
}

export async function listReportSchedules(
  query: ReportScheduleQuery
): Promise<PageResult<ReportScheduleVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      reportId: trimToNull(query.reportId) ?? undefined,
      scheduleType: trimToNull(query.scheduleType) ?? undefined,
      scheduleStatus: trimToNull(query.scheduleStatus) ?? undefined,
      keyword: trimToNull(query.keyword) ?? undefined
    }
  })
  return normalizePage<ReportScheduleVO>(unwrapResponse<unknown>(response))
}

export async function getReportSchedule(id: Id, companyId: Id): Promise<ReportScheduleVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ReportScheduleVO>(response)
}

export async function createReportSchedule(data: ReportScheduleUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
  return unwrapResponse<string>(response)
}

export async function updateReportSchedule(
  id: Id,
  data: ReportScheduleUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
}

export async function changeReportScheduleStatus(
  id: Id,
  companyId: Id,
  payload: ReportScheduleStatusPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/status`,
    method: 'post',
    params: {
      companyId: requireCompany(companyId),
      status: payload.status,
      reason: trimToNull(payload.reason) ?? undefined
    },
    headers: idempotentHeaders()
  })
}
