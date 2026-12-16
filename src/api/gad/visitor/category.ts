import request from '@/utils/request'

import { normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type {
  Id,
  VisitorCategoryQueryParams,
  VisitorCategoryUpdatePayload,
  VisitorCategoryUpsertPayload,
  VisitorCategoryVO
} from '@/types/gad/visitor/profile'

/**
 * GAD-05.1 访客分类字典 API（后端 `VisitorCategoryController`，基路径 `/gad/visitor/category`）。
 *
 * 契约要点：
 * - `GET /list` 返回纯数组（无分页信封），用 normalizeRows 收敛；
 * - 新增 / 修改 body 均含 companyId，修改额外带 version（乐观锁）；
 * - 写接口带 Idempotency-Key 请求头。
 */

const BASE_URL = '/gad/visitor/category'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，访客分类必须按公司隔离查询')
  }
  return value
}

function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-vc-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

/** 后端创建端点返回 Long，统一转 string 避免 JS 精度与类型口径不一致 */
function toId(value: Id | number | null | undefined): Id {
  return value === null || value === undefined ? '' : String(value)
}

export async function listVisitorCategories(query: VisitorCategoryQueryParams): Promise<VisitorCategoryVO[]> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      status: query.status || undefined,
      keyword: query.keyword || undefined
    }
  })
  return normalizeRows<VisitorCategoryVO>(unwrapResponse<unknown>(response))
}

export async function createVisitorCategory(data: VisitorCategoryUpsertPayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | number>(response))
}

export async function updateVisitorCategory(
  id: Id,
  data: VisitorCategoryUpdatePayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}
