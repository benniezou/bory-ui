import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ReportExportTaskActionPayload,
  ReportExportTaskCreatePayload,
  ReportExportTaskQuery,
  ReportExportTaskVO
} from '@/types/gad/report/run-export-task'

/** GAD-11 报表导出任务 API（`/gad/report/export-task`），写接口强制携带 Idempotency-Key。 */

const BASE_URL = '/gad/report/export-task'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，报表导出任务必须按公司隔离')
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
  return `gad-report-export-task-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

export async function listReportExportTasks(
  query: ReportExportTaskQuery
): Promise<PageResult<ReportExportTaskVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      reportId: trimToNull(query.reportId) ?? undefined,
      reportRunId: trimToNull(query.reportRunId) ?? undefined,
      exportFormat: trimToNull(query.exportFormat) ?? undefined,
      taskStatus: trimToNull(query.taskStatus) ?? undefined,
      requestedBy: trimToNull(query.requestedBy) ?? undefined,
      keyword: trimToNull(query.keyword) ?? undefined
    }
  })
  return normalizePage<ReportExportTaskVO>(unwrapResponse<unknown>(response))
}

export async function getReportExportTask(id: Id, companyId: Id): Promise<ReportExportTaskVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ReportExportTaskVO>(response)
}

export async function createReportExportTask(
  data: ReportExportTaskCreatePayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      companyId: requireCompany(data.companyId),
      reportId: data.reportId.trim(),
      reportRunId: trimToNull(data.reportRunId),
      exportFormat: data.exportFormat,
      exportParameters: trimToNull(data.exportParameters),
      fieldSnapshot: trimToNull(data.fieldSnapshot),
      permissionSnapshot: trimToNull(data.permissionSnapshot),
      maskingApplied: data.maskingApplied,
      reason: trimToNull(data.reason)
    },
    headers: idempotentHeaders()
  })
  return unwrapResponse<string>(response)
}

export async function startReportExportTask(
  id: Id,
  companyId: Id,
  payload?: ReportExportTaskActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/start`,
    method: 'post',
    params: {
      companyId: requireCompany(companyId),
      reason: trimToNull(payload?.reason) ?? undefined
    },
    headers: idempotentHeaders()
  })
}

export async function completeReportExportTask(
  id: Id,
  companyId: Id,
  payload: ReportExportTaskActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/complete`,
    method: 'post',
    params: {
      companyId: requireCompany(companyId),
      reason: trimToNull(payload.reason) ?? undefined
    },
    data: {
      fileRelationId: trimToNull(payload.fileRelationId),
      fileName: trimToNull(payload.fileName),
      fileSize: payload.fileSize ?? null,
      expiresAt: trimToNull(payload.expiresAt)
    },
    headers: idempotentHeaders()
  })
}

export async function failReportExportTask(
  id: Id,
  companyId: Id,
  payload: ReportExportTaskActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/fail`,
    method: 'post',
    params: {
      companyId: requireCompany(companyId),
      reason: trimToNull(payload.reason) ?? undefined
    },
    data: { errorMessage: trimToNull(payload.errorMessage) },
    headers: idempotentHeaders()
  })
}

export async function cancelReportExportTask(
  id: Id,
  companyId: Id,
  payload?: ReportExportTaskActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: {
      companyId: requireCompany(companyId),
      reason: trimToNull(payload?.reason) ?? undefined
    },
    headers: idempotentHeaders()
  })
}

export async function expireReportExportTask(
  id: Id,
  companyId: Id,
  payload?: ReportExportTaskActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/expire`,
    method: 'post',
    params: {
      companyId: requireCompany(companyId),
      reason: trimToNull(payload?.reason) ?? undefined
    },
    headers: idempotentHeaders()
  })
}
