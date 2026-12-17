import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ReportDefinitionNewVersionPayload,
  ReportDefinitionPublishPayload,
  ReportDefinitionQuery,
  ReportDefinitionStatusPayload,
  ReportDefinitionUpsertPayload,
  ReportDefinitionVO
} from '@/types/gad/report/catalog-definition'

/**
 * GAD-11 报表定义 API（`/gad/report/definition`）。
 *
 * - 列表 `GET /list`、详情 `GET /{id}?companyId=`；
 * - 新增 `POST` / 修改 `PUT /{id}`（仅 DRAFT 可修改，编码不可变更）；
 * - 状态变更 `POST /{id}/status`、发布 `POST /{id}/publish`、版本升级 `POST /{id}/new-version`；
 * - 写接口均生成新的 `Idempotency-Key`。
 */

const BASE_URL = '/gad/report/definition'

function idPath(id: string | number): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: string | number | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司ID，报表定义必须按公司上下文操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-rpt-def-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function buildUpsertBody(payload: ReportDefinitionUpsertPayload): Record<string, unknown> {
  return {
    scopeType: payload.scopeType,
    companyId: payload.scopeType === 'GROUP' ? null : requireCompany(payload.companyId),
    reportCode: payload.reportCode.trim(),
    reportName: payload.reportName.trim(),
    categoryId: idOrNull(payload.categoryId),
    reportType: payload.reportType,
    reportDomain: payload.reportDomain.trim().toUpperCase(),
    reportDescription: trimOrNull(payload.reportDescription),
    datasetId: idOrNull(payload.datasetId),
    reportConfig: trimOrNull(payload.reportConfig),
    defaultParameters: trimOrNull(payload.defaultParameters),
    defaultSortConfig: trimOrNull(payload.defaultSortConfig),
    permissionCode: trimOrNull(payload.permissionCode),
    reason: trimOrNull(payload.reason)
  }
}

export async function listReportDefinitions(
  query: ReportDefinitionQuery
): Promise<PageResult<ReportDefinitionVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      scopeType: query.scopeType || undefined,
      categoryId: query.categoryId?.trim() || undefined,
      reportType: query.reportType || undefined,
      reportDomain: query.reportDomain?.trim() || undefined,
      reportStatus: query.reportStatus || undefined,
      permissionCode: query.permissionCode?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<ReportDefinitionVO>(unwrapResponse<unknown>(response))
}

export async function getReportDefinition(
  id: string | number,
  companyId: string | number
): Promise<ReportDefinitionVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ReportDefinitionVO>(response)
}

export async function createReportDefinition(
  payload: ReportDefinitionUpsertPayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateReportDefinition(
  id: string | number,
  payload: ReportDefinitionUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function changeReportDefinitionStatus(
  id: string | number,
  payload: ReportDefinitionStatusPayload
): Promise<void> {
  const companyId = requireCompany(payload.companyId)
  await request({
    url: `${BASE_URL}/${idPath(id)}/status`,
    method: 'post',
    params: { companyId },
    data: {
      companyId,
      targetStatus: payload.targetStatus,
      reason: trimOrNull(payload.reason)
    },
    headers: idempotentHeaders()
  })
}

export async function publishReportDefinition(
  id: string | number,
  payload: ReportDefinitionPublishPayload
): Promise<string> {
  const companyId = requireCompany(payload.companyId)
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/publish`,
    method: 'post',
    params: { companyId },
    data: {
      companyId,
      reason: trimOrNull(payload.reason)
    },
    headers: idempotentHeaders()
  })
  const published = unwrapResponse<string | number | null>(response)
  return published === null || published === undefined ? '' : String(published)
}

export async function newReportDefinitionVersion(
  id: string | number,
  payload: ReportDefinitionNewVersionPayload
): Promise<string> {
  const companyId = requireCompany(payload.companyId)
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/new-version`,
    method: 'post',
    params: { companyId },
    data: {
      companyId,
      reason: trimOrNull(payload.reason)
    },
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}
