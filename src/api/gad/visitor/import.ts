import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  Id,
  VisitorImportBatchCreatePayload,
  VisitorImportBatchPage,
  VisitorImportBatchQueryParams,
  VisitorImportBatchVO
} from '@/types/gad/visitor/profile'

/**
 * GAD-05 访客历史台账导入 API（后端 `VisitorImportController`，基路径 `/gad/visitor/import`）。
 *
 * 契约要点：
 * - 上传预检 `POST /batch` 仅接受低敏字段（姓名/单位/手机/分类），结构禁止证件号；
 * - 预检后批次状态 PRECHECKED，人工确认导入 confirm / 取消 cancel 的 companyId、version 为 query 参数；
 * - 写接口带 Idempotency-Key 请求头。
 */

const BASE_URL = '/gad/visitor/import'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，导入批次必须按公司隔离查询')
  }
  return value
}

function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-vi-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

/** 后端创建端点返回 Long，统一转 string 避免 JS 精度与类型口径不一致 */
function toId(value: Id | number | null | undefined): Id {
  return value === null || value === undefined ? '' : String(value)
}

export async function listImportBatches(
  query: VisitorImportBatchQueryParams
): Promise<VisitorImportBatchPage> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/batch/list`,
    method: 'get',
    params: {
      companyId,
      status: query.status || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<VisitorImportBatchVO>(unwrapResponse<unknown>(response))
}

export async function getImportBatch(id: Id, companyId: Id): Promise<VisitorImportBatchVO> {
  const response = await request({
    url: `${BASE_URL}/batch/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VisitorImportBatchVO>(response)
}

export async function createImportBatch(data: VisitorImportBatchCreatePayload): Promise<Id> {
  const companyId = requireCompany(data.companyId)
  const response = await request({
    url: `${BASE_URL}/batch`,
    method: 'post',
    data: {
      companyId,
      fileRelationId: data.fileRelationId || undefined,
      rows: data.rows
    },
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | number>(response))
}

export async function confirmImportBatch(
  id: Id,
  params: { companyId: Id; version: number }
): Promise<void> {
  await request({
    url: `${BASE_URL}/batch/${idPath(id)}/confirm`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version
    },
    headers: idempotentHeaders()
  })
}

export async function cancelImportBatch(
  id: Id,
  params: { companyId: Id; version: number }
): Promise<void> {
  await request({
    url: `${BASE_URL}/batch/${idPath(id)}/cancel`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version
    },
    headers: idempotentHeaders()
  })
}
