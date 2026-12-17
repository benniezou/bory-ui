import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  CanteenMealRecordLineQuery,
  CanteenMealRecordLineReplacePayload,
  CanteenMealRecordLineRequestPayload,
  CanteenMealRecordLineVO
} from '@/types/gad/canteen/meal/meal-record-line'
import type { PageResult } from '@/types/gad/common/api'

/**
 * GAD-07 员工就餐记录菜品明细 API（后端 `CanteenMealRecordLineController`，基路径 `/gad/canteen/meal-record-line`）。
 * 列表查询后端强制要求 mealRecordId；新增通过 query 传 companyId/mealRecordId，明细金额合计必须与就餐记录一致。
 */

const BASE_URL = '/gad/canteen/meal-record-line'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，就餐明细必须按公司隔离操作')
  }
  return value
}

function requireMealRecordId(mealRecordId?: Id | null): string {
  const value = mealRecordId === null || mealRecordId === undefined ? '' : String(mealRecordId).trim()
  if (value === '') {
    throw new Error('缺少就餐记录ID，菜品明细必须指定就餐记录')
  }
  return value
}

function trimOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function optionalNumber(value?: number | string | null): number | null {
  if (value === null || value === undefined || value === '') return null
  return typeof value === 'number' ? value : Number(value)
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-cmrl-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function buildLineBody(data: CanteenMealRecordLineRequestPayload): Record<string, unknown> {
  return {
    lineNo: data.lineNo === undefined || data.lineNo === null ? null : data.lineNo,
    dishId: trimOrNull(data.dishId),
    dishCodeSnapshot: trimOrNull(data.dishCodeSnapshot),
    dishNameSnapshot: trimOrNull(data.dishNameSnapshot),
    quantity: data.quantity,
    unitPrice: optionalNumber(data.unitPrice),
    grossAmount: data.grossAmount,
    subsidyAmount: optionalNumber(data.subsidyAmount),
    payableAmount: optionalNumber(data.payableAmount),
    currencyCode: trimOrNull(data.currencyCode)
  }
}

// ---------------------------------------------------------------- 查询

export async function listCanteenMealRecordLines(
  query: CanteenMealRecordLineQuery
): Promise<PageResult<CanteenMealRecordLineVO>> {
  const companyId = requireCompany(query.companyId)
  const mealRecordId = requireMealRecordId(query.mealRecordId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      mealRecordId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      dishId: query.dishId?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<CanteenMealRecordLineVO>(unwrapResponse<unknown>(response))
}

export async function getCanteenMealRecordLine(
  id: Id,
  companyId: Id
): Promise<CanteenMealRecordLineVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<CanteenMealRecordLineVO>(response)
}

// ---------------------------------------------------------------- 写入

export async function addCanteenMealRecordLine(
  companyId: Id,
  mealRecordId: Id,
  data: CanteenMealRecordLineRequestPayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    params: {
      companyId: requireCompany(companyId),
      mealRecordId: requireMealRecordId(mealRecordId)
    },
    data: buildLineBody(data),
    headers: idempotentHeaders()
  })
  const id = unwrapResponse<Id | number | null>(response)
  return id === null || id === undefined ? '' : String(id)
}

export async function updateCanteenMealRecordLine(
  id: Id,
  companyId: Id,
  data: CanteenMealRecordLineRequestPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    params: { companyId: requireCompany(companyId) },
    data: buildLineBody(data),
    headers: idempotentHeaders()
  })
}

export async function replaceCanteenMealRecordLines(
  payload: CanteenMealRecordLineReplacePayload
): Promise<number> {
  const response = await request({
    url: `${BASE_URL}/replace`,
    method: 'post',
    data: {
      companyId: requireCompany(payload.companyId),
      mealRecordId: requireMealRecordId(payload.mealRecordId),
      items: payload.items.map((item) => buildLineBody(item)),
      reason: trimOrNull(payload.reason),
      changeReason: trimOrNull(payload.changeReason)
    },
    headers: idempotentHeaders()
  })
  const count = unwrapResponse<number | string | null>(response)
  return count === null || count === undefined ? 0 : Number(count)
}
