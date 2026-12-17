import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  DishQuery,
  DishUpsertPayload,
  DishVO
} from '@/types/gad/canteen/dish'

/**
 * GAD-07.5 菜品档案 API（`CanteenDishController`，基路径 `/gad/canteen/dish`）。
 *
 * - 查询与详情按 companyId 隔离；
 * - 写接口均带 Idempotency-Key 请求头，状态变更的 companyId 为 query 参数；
 * - 菜品编码创建后不可变，所属分类须启用，营养信息须为合法 JSON。
 */

const BASE_URL = '/gad/canteen/dish'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，菜品必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-dish-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function buildBody(data: DishUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    dishCode: trimOrNull(data.dishCode),
    dishName: trimOrNull(data.dishName),
    categoryId: queryId(data.categoryId) ?? null,
    dishType: trimOrNull(data.dishType),
    specification: trimOrNull(data.specification),
    unitCode: trimOrNull(data.unitCode),
    standardPrice: nullableNumber(data.standardPrice),
    costReference: nullableNumber(data.costReference),
    currencyCode: trimOrNull(data.currencyCode),
    allergenInfo: trimOrNull(data.allergenInfo),
    nutritionInfo: trimOrNull(data.nutritionInfo),
    imageFileRelationId: queryId(data.imageFileRelationId) ?? null,
    status: trimOrNull(data.status),
    remark: trimOrNull(data.remark),
    changeReason: trimOrNull(data.changeReason)
  }
}

export async function listDishes(query: DishQuery): Promise<PageResult<DishVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      categoryId: queryId(query.categoryId),
      dishType: query.dishType?.trim() || undefined,
      status: query.status?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<DishVO>(unwrapResponse<unknown>(response))
}

export async function getDish(id: Id, companyId: Id): Promise<DishVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<DishVO>(response)
}

export async function createDish(data: DishUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildBody(data),
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | number>(response))
}

export async function updateDish(id: Id, data: DishUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildBody(data),
    headers: idempotentHeaders()
  })
}

export async function changeDishStatus(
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
