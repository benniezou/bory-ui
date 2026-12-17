import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  MealPeriodQuery,
  MealPeriodUpsertPayload,
  MealPeriodVO
} from '@/types/gad/canteen/meal-period'

/**
 * GAD-07.3 餐厅餐次定义 API（`CanteenMealPeriodController`，基路径 `/gad/canteen/meal-period`）。
 *
 * - 查询与详情按 companyId 隔离；
 * - 写接口均带 Idempotency-Key 请求头，状态变更的 companyId 为 query 参数；
 * - 所属餐厅与餐次编码创建后不可变，供餐开始时间必须早于结束时间。
 */

const BASE_URL = '/gad/canteen/meal-period'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，餐厅餐次必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-meal-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function toId(value: Id | number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value)
}

function trimOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const trimmed = String(value).trim()
  return trimmed === '' ? null : trimmed
}

function queryId(value?: Id | null): string | undefined {
  const trimmed = value === null || value === undefined ? '' : String(value).trim()
  return trimmed === '' ? undefined : trimmed
}

function nullableNumber(value?: number | null): number | null {
  return value === null || value === undefined || Number.isNaN(value) ? null : value
}

function buildBody(data: MealPeriodUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    canteenId: queryId(data.canteenId) ?? null,
    mealCode: trimOrNull(data.mealCode),
    mealName: trimOrNull(data.mealName),
    mealType: trimOrNull(data.mealType),
    serviceStartTime: trimOrNull(data.serviceStartTime),
    serviceEndTime: trimOrNull(data.serviceEndTime),
    bookingRequired: nullableNumber(data.bookingRequired),
    bookingCutoffMinutes: nullableNumber(data.bookingCutoffMinutes),
    defaultPrice: nullableNumber(data.defaultPrice),
    currencyCode: trimOrNull(data.currencyCode),
    status: trimOrNull(data.status),
    sortOrder: nullableNumber(data.sortOrder),
    changeReason: trimOrNull(data.changeReason)
  }
}

export async function listMealPeriods(query: MealPeriodQuery): Promise<PageResult<MealPeriodVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      canteenId: queryId(query.canteenId),
      mealType: query.mealType?.trim() || undefined,
      status: query.status?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<MealPeriodVO>(unwrapResponse<unknown>(response))
}

export async function getMealPeriod(id: Id, companyId: Id): Promise<MealPeriodVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<MealPeriodVO>(response)
}

export async function createMealPeriod(data: MealPeriodUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildBody(data),
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | number>(response))
}

export async function updateMealPeriod(id: Id, data: MealPeriodUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildBody(data),
    headers: idempotentHeaders()
  })
}

export async function changeMealPeriodStatus(
  id: Id,
  companyId: Id,
  targetStatus: string,
  reason?: string
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/status`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { targetStatus, reason: trimOrNull(reason) ?? undefined },
    headers: idempotentHeaders()
  })
}
