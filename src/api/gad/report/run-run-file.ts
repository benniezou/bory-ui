import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ReportRunFileActionPayload,
  ReportRunFileBindPayload,
  ReportRunFileQuery,
  ReportRunFileVO
} from '@/types/gad/report/run-run-file'

/** GAD-11 报表运行结果文件 API（`/gad/report/run-file`），写接口强制携带 Idempotency-Key。 */

const BASE_URL = '/gad/report/run-file'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，报表运行结果文件必须按公司隔离')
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
  return `gad-report-run-file-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

export async function listReportRunFiles(
  query: ReportRunFileQuery
): Promise<PageResult<ReportRunFileVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      reportRunId: trimToNull(query.reportRunId) ?? undefined,
      fileType: trimToNull(query.fileType) ?? undefined,
      fileStatus: trimToNull(query.fileStatus) ?? undefined
    }
  })
  return normalizePage<ReportRunFileVO>(unwrapResponse<unknown>(response))
}

export async function getReportRunFile(id: Id, companyId: Id): Promise<ReportRunFileVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ReportRunFileVO>(response)
}

export async function bindReportRunFile(data: ReportRunFileBindPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      companyId: requireCompany(data.companyId),
      reportRunId: data.reportRunId.trim(),
      fileRelationId: data.fileRelationId.trim(),
      fileType: data.fileType,
      fileName: data.fileName.trim(),
      fileSize: data.fileSize ?? null,
      expiresAt: trimToNull(data.expiresAt),
      reason: trimToNull(data.reason)
    },
    headers: idempotentHeaders()
  })
  return unwrapResponse<string>(response)
}

export async function invalidateReportRunFile(
  id: Id,
  companyId: Id,
  payload?: ReportRunFileActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/invalidate`,
    method: 'post',
    params: {
      companyId: requireCompany(companyId),
      reason: trimToNull(payload?.reason) ?? undefined
    },
    headers: idempotentHeaders()
  })
}
