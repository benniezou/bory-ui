import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  DishCategoryQuery,
  DishCategoryUpsertPayload,
  DishCategoryVO
} from '@/types/gad/canteen/dish-category'

/**
 * GAD-07.4 菜品分类 API（`CanteenDishCategoryController`，基路径 `/gad/canteen/dish-category`）。
 *
 * - 查询与详情按 companyId 隔离；
 * - 写接口均带 Idempotency-Key 请求头，状态变更的 companyId 为 query 参数；
 * - 分类编码创建后不可变，上级分类不能选择自身或下级，存在下级时不可调整上级。
 */

const BASE_URL = '/gad/canteen/dish-category'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，菜品分类必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-dish-cat-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function buildBody(data: DishCategoryUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    categoryCode: trimOrNull(data.categoryCode),
    categoryName: trimOrNull(data.categoryName),
    parentId: queryId(data.parentId) ?? null,
    sortOrder: nullableNumber(data.sortOrder),
    status: trimOrNull(data.status),
    remark: trimOrNull(data.remark),
    changeReason: trimOrNull(data.changeReason)
  }
}

export async function listDishCategories(query: DishCategoryQuery): Promise<PageResult<DishCategoryVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      parentId: queryId(query.parentId),
      status: query.status?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<DishCategoryVO>(unwrapResponse<unknown>(response))
}

export async function getDishCategory(id: Id, companyId: Id): Promise<DishCategoryVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<DishCategoryVO>(response)
}

export async function createDishCategory(data: DishCategoryUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildBody(data),
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | number>(response))
}

export async function updateDishCategory(id: Id, data: DishCategoryUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildBody(data),
    headers: idempotentHeaders()
  })
}

export async function changeDishCategoryStatus(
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
