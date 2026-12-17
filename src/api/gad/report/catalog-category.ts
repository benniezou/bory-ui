import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ReportCategoryQuery,
  ReportCategoryStatusPayload,
  ReportCategoryUpsertPayload,
  ReportCategoryVO
} from '@/types/gad/report/catalog-category'

/**
 * GAD-11 报表分类 API（`/gad/report/category`）。
 *
 * - 列表 `GET /list`、详情 `GET /{id}?companyId=`；
 * - 新增 `POST` / 修改 `PUT /{id}` 提交 `ReportCategoryUpsertRequest`（GROUP 范围 companyId 传 null）；
 * - 状态变更 `POST /{id}/status`（ACTIVE ⇄ INACTIVE）；
 * - 写接口均生成新的 `Idempotency-Key`。
 */

const BASE_URL = '/gad/report/category'

function idPath(id: string | number): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: string | number | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司ID，报表分类必须按公司上下文操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-rpt-cat-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function buildUpsertBody(payload: ReportCategoryUpsertPayload): Record<string, unknown> {
  return {
    scopeType: payload.scopeType,
    companyId: payload.scopeType === 'GROUP' ? null : requireCompany(payload.companyId),
    categoryCode: payload.categoryCode.trim(),
    categoryName: payload.categoryName.trim(),
    parentId: idOrNull(payload.parentId),
    sortOrder: payload.sortOrder ?? null,
    remark: trimOrNull(payload.remark),
    reason: trimOrNull(payload.reason)
  }
}

export async function listReportCategories(
  query: ReportCategoryQuery
): Promise<PageResult<ReportCategoryVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      scopeType: query.scopeType || undefined,
      status: query.status || undefined,
      parentId: query.parentId?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<ReportCategoryVO>(unwrapResponse<unknown>(response))
}

export async function getReportCategory(
  id: string | number,
  companyId: string | number
): Promise<ReportCategoryVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ReportCategoryVO>(response)
}

export async function createReportCategory(payload: ReportCategoryUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateReportCategory(
  id: string | number,
  payload: ReportCategoryUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function changeReportCategoryStatus(
  id: string | number,
  payload: ReportCategoryStatusPayload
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
