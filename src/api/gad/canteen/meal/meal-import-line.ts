import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  CanteenMealImportLineQuery,
  CanteenMealImportLineUpsertPayload,
  CanteenMealImportLineVO
} from '@/types/gad/canteen/meal/meal-import-line'
import type { PageResult } from '@/types/gad/common/api'

/**
 * GAD-07 员工就餐导入明细 API（后端 `CanteenMealImportLineController`，基路径 `/gad/canteen/meal-import-line`）。
 * 列表查询后端强制要求 batchId，明细写操作需 Idempotency-Key 请求头。
 */

const BASE_URL = '/gad/canteen/meal-import-line'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，导入明细必须按公司隔离操作')
  }
  return value
}

function requireBatchId(batchId?: Id | null): string {
  const value = batchId === null || batchId === undefined ? '' : String(batchId).trim()
  if (value === '') {
    throw new Error('缺少导入批次ID，导入明细查询必须指定导入批次')
  }
  return value
}

function trimOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-cmil-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listCanteenMealImportLines(
  query: CanteenMealImportLineQuery
): Promise<PageResult<CanteenMealImportLineVO>> {
  const companyId = requireCompany(query.companyId)
  const batchId = requireBatchId(query.batchId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      batchId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      lineStatus: query.lineStatus || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<CanteenMealImportLineVO>(unwrapResponse<unknown>(response))
}

export async function getCanteenMealImportLine(
  id: Id,
  companyId: Id
): Promise<CanteenMealImportLineVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<CanteenMealImportLineVO>(response)
}

// ---------------------------------------------------------------- 写入

function buildBody(data: CanteenMealImportLineUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    batchId: requireBatchId(data.batchId),
    lineNo: data.lineNo,
    sourceRecordNo: trimOrNull(data.sourceRecordNo),
    sourceSnapshot: data.sourceSnapshot.trim(),
    idempotencyKey: data.idempotencyKey.trim(),
    changeReason: trimOrNull(data.changeReason)
  }
}

export async function createCanteenMealImportLine(
  data: CanteenMealImportLineUpsertPayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildBody(data),
    headers: idempotentHeaders()
  })
  const id = unwrapResponse<Id | number | null>(response)
  return id === null || id === undefined ? '' : String(id)
}

export async function updateCanteenMealImportLine(
  id: Id,
  data: CanteenMealImportLineUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildBody(data),
    headers: idempotentHeaders()
  })
}
