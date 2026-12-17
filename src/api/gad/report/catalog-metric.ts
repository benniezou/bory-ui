import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ReportMetricQuery,
  ReportMetricStatusPayload,
  ReportMetricUpsertPayload,
  ReportMetricVO
} from '@/types/gad/report/catalog-metric'

/**
 * GAD-11 报表指标 API（`/gad/report/metric`）。
 *
 * - 列表 `GET /list`、详情 `GET /{id}?companyId=`；
 * - 新增 `POST` / 修改 `PUT /{id}`（编码与归属范围不可变更；修改时携带 metricVersion 做乐观锁校验）；
 * - 状态变更 `POST /{id}/status`（ACTIVE ⇄ INACTIVE）；
 * - 写接口均生成新的 `Idempotency-Key`。
 */

const BASE_URL = '/gad/report/metric'

function idPath(id: string | number): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: string | number | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司ID，报表指标必须按公司上下文操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-rpt-metric-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function trimOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function buildUpsertBody(payload: ReportMetricUpsertPayload): Record<string, unknown> {
  return {
    scopeType: payload.scopeType,
    companyId: payload.scopeType === 'GROUP' ? null : requireCompany(payload.companyId),
    metricCode: payload.metricCode.trim(),
    metricName: payload.metricName.trim(),
    metricDomain: payload.metricDomain.trim(),
    metricType: payload.metricType,
    datasetId: payload.datasetId.trim(),
    expressionConfig: payload.expressionConfig.trim(),
    unitName: trimOrNull(payload.unitName),
    precisionScale: payload.precisionScale ?? 2,
    currencyMode: payload.currencyMode ?? null,
    metricDescription: trimOrNull(payload.metricDescription),
    metricVersion: payload.metricVersion ?? null,
    reason: trimOrNull(payload.reason)
  }
}

export async function listReportMetrics(
  query: ReportMetricQuery
): Promise<PageResult<ReportMetricVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      scopeType: query.scopeType || undefined,
      metricDomain: query.metricDomain?.trim() || undefined,
      metricType: query.metricType || undefined,
      datasetId: query.datasetId?.trim() || undefined,
      currencyMode: query.currencyMode || undefined,
      metricStatus: query.metricStatus || undefined,
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<ReportMetricVO>(unwrapResponse<unknown>(response))
}

export async function getReportMetric(
  id: string | number,
  companyId: string | number
): Promise<ReportMetricVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ReportMetricVO>(response)
}

export async function createReportMetric(payload: ReportMetricUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateReportMetric(
  id: string | number,
  payload: ReportMetricUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function changeReportMetricStatus(
  id: string | number,
  payload: ReportMetricStatusPayload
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
