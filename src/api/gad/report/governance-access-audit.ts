import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ReportAccessAuditQuery,
  ReportAccessAuditRecordPayload,
  ReportAccessAuditVO
} from '@/types/gad/report/governance-access-audit'

/**
 * GAD-11 报表访问审计 API（`/gad/report/access-audit`）。
 *
 * - 列表 `GET /list`（时间范围参数由 `yyyy-MM-dd HH:mm:ss` 转为 ISO `T` 分隔）；
 * - 详情 `GET /{id}?companyId=`；
 * - 登记 `POST`（只追加，无修改/删除；非 SUCCESS 必须提供失败原因）；
 * - 写接口生成新的 `Idempotency-Key`；`accessedAt` 在 JSON 体中按 `yyyy-MM-dd HH:mm:ss` 传递。
 */

const BASE_URL = '/gad/report/access-audit'

function idPath(id: string | number): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: string | number | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司ID，报表访问审计必须按公司上下文操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-rpt-audit-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function trimOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function idOrNull(value?: string | number | null): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text === '' ? null : text
}

function toQueryDateTime(value?: string | null): string | undefined {
  const text = value === null || value === undefined ? '' : value.trim()
  if (text === '') return undefined
  return text.includes('T') ? text : text.replace(' ', 'T')
}

export async function listReportAccessAudits(
  query: ReportAccessAuditQuery
): Promise<PageResult<ReportAccessAuditVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      userId: query.userId?.trim() || undefined,
      reportId: query.reportId?.trim() || undefined,
      reportRunId: query.reportRunId?.trim() || undefined,
      accessType: query.accessType || undefined,
      accessResult: query.accessResult || undefined,
      accessedFrom: toQueryDateTime(query.accessedFrom),
      accessedTo: toQueryDateTime(query.accessedTo),
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<ReportAccessAuditVO>(unwrapResponse<unknown>(response))
}

export async function getReportAccessAudit(
  id: string | number,
  companyId: string | number
): Promise<ReportAccessAuditVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ReportAccessAuditVO>(response)
}

export async function recordReportAccessAudit(
  payload: ReportAccessAuditRecordPayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      companyId: requireCompany(payload.companyId),
      userId: idOrNull(payload.userId),
      reportId: idOrNull(payload.reportId),
      reportRunId: idOrNull(payload.reportRunId),
      accessType: payload.accessType,
      accessResult: payload.accessResult,
      dataScopeSnapshot: trimOrNull(payload.dataScopeSnapshot),
      parameterSummary: trimOrNull(payload.parameterSummary),
      clientIp: trimOrNull(payload.clientIp),
      userAgent: trimOrNull(payload.userAgent),
      failureReason: trimOrNull(payload.failureReason),
      accessedAt: trimOrNull(payload.accessedAt),
      reason: trimOrNull(payload.reason)
    },
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}
