/**
 * GAD-07 员工餐厅：就餐消费冲销接口（/gad/canteen/meal-reversal）。
 */
import request from '@/utils/request'

import type { PageResult } from '@/types/gad/common/api'
import type {
  CanteenMealReversalCreatePayload,
  CanteenMealReversalQuery,
  CanteenMealReversalVO
} from '@/types/gad/canteen/meal/meal-reversal'
import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'

const BASE_URL = '/gad/canteen/meal-reversal'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId: Id | null | undefined): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，无法访问就餐冲销接口')
  }
  return value
}

function requireId(value: Id | null | undefined, label: string): string {
  const text = value === null || value === undefined ? '' : String(value).trim()
  if (text === '') {
    throw new Error(`${label}不能为空`)
  }
  return text
}

function trimOrNull(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function newIdempotencyKey(): string {
  const cryptoObj = globalThis.crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-meal-reversal-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

export async function listCanteenMealReversals(
  query: CanteenMealReversalQuery
): Promise<PageResult<CanteenMealReversalVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      mealRecordId: query.mealRecordId === undefined || query.mealRecordId === '' ? undefined : query.mealRecordId,
      reversalStatus: query.reversalStatus || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<CanteenMealReversalVO>(unwrapResponse(response))
}

export async function getCanteenMealReversal(id: Id, companyId: Id): Promise<CanteenMealReversalVO> {
  const resolvedCompanyId = requireCompany(companyId)
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: resolvedCompanyId }
  })
  return unwrapResponse<CanteenMealReversalVO>(response)
}

export async function createCanteenMealReversal(data: CanteenMealReversalCreatePayload): Promise<string> {
  const companyId = requireCompany(data.companyId)
  const mealRecordId = requireId(data.mealRecordId, '就餐记录ID')
  const confirmedBy = requireId(data.confirmedBy, '确认人ID')
  const payload = {
    companyId,
    mealRecordId,
    reversalAmount: Number(data.reversalAmount),
    currencyCode: trimOrNull(data.currencyCode),
    reversalReason: (data.reversalReason ?? '').trim(),
    reversalStatus: data.reversalStatus ?? 'CONFIRMED',
    confirmedBy,
    changeReason: trimOrNull(data.changeReason)
  }
  const response = await request({
    url: BASE_URL,
    method: 'post',
    headers: { 'Idempotency-Key': newIdempotencyKey() },
    data: payload
  })
  const result = unwrapResponse<Id | null>(response)
  return result === null || result === undefined ? '' : String(result)
}
