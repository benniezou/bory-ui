import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  CanteenMealImportBatchActionPayload,
  CanteenMealImportBatchCreatePayload,
  CanteenMealImportBatchQuery,
  CanteenMealImportBatchVO
} from '@/types/gad/canteen/meal/meal-import-batch'
import type { PageResult } from '@/types/gad/common/api'

/**
 * GAD-07 员工就餐导入批次 API（后端 `CanteenMealImportBatchController`，基路径 `/gad/canteen/meal-import-batch`）。
 */

const BASE_URL = '/gad/canteen/meal-import-batch'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，导入批次必须按公司隔离操作')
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
  return `gad-cmib-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listCanteenMealImportBatches(
  query: CanteenMealImportBatchQuery
): Promise<PageResult<CanteenMealImportBatchVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      canteenId: query.canteenId?.trim() || undefined,
      sourceSystem: query.sourceSystem?.trim() || undefined,
      batchStatus: query.batchStatus || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<CanteenMealImportBatchVO>(unwrapResponse<unknown>(response))
}

export async function getCanteenMealImportBatch(
  id: Id,
  companyId: Id
): Promise<CanteenMealImportBatchVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<CanteenMealImportBatchVO>(response)
}

// ---------------------------------------------------------------- 写入

export async function createCanteenMealImportBatch(
  data: CanteenMealImportBatchCreatePayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      companyId: requireCompany(data.companyId),
      canteenId: data.canteenId.trim(),
      sourceSystem: data.sourceSystem.trim(),
      fileRelationId: trimOrNull(data.fileRelationId),
      changeReason: trimOrNull(data.changeReason)
    },
    headers: idempotentHeaders()
  })
  const id = unwrapResponse<Id | number | null>(response)
  return id === null || id === undefined ? '' : String(id)
}

async function postBatchAction(
  action: 'precheck' | 'confirm' | 'process' | 'cancel',
  id: Id,
  payload: CanteenMealImportBatchActionPayload
): Promise<void> {
  const companyId = requireCompany(payload.companyId)
  const reason = trimOrNull(payload.reason)
  const changeReason = trimOrNull(payload.changeReason)
  await request({
    url: `${BASE_URL}/${idPath(id)}/${action}`,
    method: 'post',
    params: { companyId },
    data: {
      reason: reason ?? undefined,
      changeReason: changeReason ?? undefined
    },
    headers: idempotentHeaders()
  })
}

export async function precheckCanteenMealImportBatch(
  id: Id,
  payload: CanteenMealImportBatchActionPayload
): Promise<void> {
  await postBatchAction('precheck', id, payload)
}

export async function confirmCanteenMealImportBatch(
  id: Id,
  payload: CanteenMealImportBatchActionPayload
): Promise<void> {
  await postBatchAction('confirm', id, payload)
}

export async function processCanteenMealImportBatch(
  id: Id,
  payload: CanteenMealImportBatchActionPayload
): Promise<void> {
  await postBatchAction('process', id, payload)
}

export async function cancelCanteenMealImportBatch(
  id: Id,
  payload: CanteenMealImportBatchActionPayload
): Promise<void> {
  await postBatchAction('cancel', id, payload)
}
