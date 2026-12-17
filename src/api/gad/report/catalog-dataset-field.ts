import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ReportDatasetFieldQuery,
  ReportDatasetFieldStatusPayload,
  ReportDatasetFieldUpsertPayload,
  ReportDatasetFieldVO
} from '@/types/gad/report/catalog-dataset-field'

/**
 * GAD-11 数据集字段白名单 API（`/gad/report/dataset-field`）。
 *
 * - 列表 `GET /list` 必须携带 `datasetId`（服务层强校验）与公司上下文；
 * - 详情 `GET /{id}?companyId=`；
 * - 新增 `POST` / 修改 `PUT /{id}` / 状态变更 `POST /{id}/status` 仅在所属数据集 DRAFT 时允许；
 * - 写接口均生成新的 `Idempotency-Key`。
 */

const BASE_URL = '/gad/report/dataset-field'

function idPath(id: string | number): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: string | number | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司ID，数据集字段必须按公司上下文操作')
  }
  return value
}

function requireDatasetId(datasetId?: string | number | null): string {
  const value = datasetId === null || datasetId === undefined ? '' : String(datasetId).trim()
  if (value === '') {
    throw new Error('缺少数据集ID，查询字段白名单必须指定数据集')
  }
  if (!/^[1-9]\d*$/.test(value)) {
    throw new Error('数据集ID必须为正整数')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-rpt-dsf-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function trimOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function buildUpsertBody(payload: ReportDatasetFieldUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(payload.companyId),
    datasetId: requireDatasetId(payload.datasetId),
    fieldCode: payload.fieldCode.trim(),
    fieldName: payload.fieldName.trim(),
    sourceField: trimOrNull(payload.sourceField),
    fieldType: payload.fieldType,
    fieldRole: payload.fieldRole,
    aggregationType: payload.aggregationType ?? null,
    isFilterable: payload.isFilterable,
    isSortable: payload.isSortable,
    isExportable: payload.isExportable,
    isSensitive: payload.isSensitive,
    maskRule: trimOrNull(payload.maskRule),
    sortOrder: payload.sortOrder ?? 0,
    reason: trimOrNull(payload.reason)
  }
}

export async function listReportDatasetFields(
  query: ReportDatasetFieldQuery
): Promise<PageResult<ReportDatasetFieldVO>> {
  const companyId = requireCompany(query.companyId)
  const datasetId = requireDatasetId(query.datasetId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      datasetId,
      fieldType: query.fieldType || undefined,
      fieldRole: query.fieldRole || undefined,
      fieldStatus: query.fieldStatus || undefined,
      isSensitive:
        query.isSensitive === '' || query.isSensitive === undefined ? undefined : query.isSensitive,
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<ReportDatasetFieldVO>(unwrapResponse<unknown>(response))
}

export async function getReportDatasetField(
  id: string | number,
  companyId: string | number
): Promise<ReportDatasetFieldVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ReportDatasetFieldVO>(response)
}

export async function createReportDatasetField(
  payload: ReportDatasetFieldUpsertPayload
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

export async function updateReportDatasetField(
  id: string | number,
  payload: ReportDatasetFieldUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function changeReportDatasetFieldStatus(
  id: string | number,
  payload: ReportDatasetFieldStatusPayload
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
