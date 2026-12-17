import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  CategoryAttributeQuery,
  CategoryAttributeStatusPayload,
  CategoryAttributeUpsertPayload,
  CategoryAttributeVO
} from '@/types/gad/resource/category-attribute'

/**
 * GAD-03 资源分类属性 API（`/gad/resource/category-attribute`）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /、PUT /{id}、POST /{id}/status；
 * - 写接口均声明 Idempotency-Key，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/resource/category-attribute'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function trimText(value?: string | null): string | null {
  const text = (value ?? '').trim()
  return text === '' ? null : text
}

function requireCategoryId(value: Id | null | undefined): string {
  const text = value === null || value === undefined ? '' : String(value).trim()
  if (text === '') {
    throw new Error('缺少资源分类ID')
  }
  return text
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-resource-category-attribute-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listCategoryAttributes(
  query: CategoryAttributeQuery
): Promise<PageResult<CategoryAttributeVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      categoryId: trimText(query.categoryId) ?? undefined,
      fieldType: trimText(query.fieldType) ?? undefined,
      status: trimText(query.status) ?? undefined,
      keyword: trimText(query.keyword) ?? undefined
    }
  })
  return normalizePage<CategoryAttributeVO>(unwrapResponse<unknown>(response))
}

export async function getCategoryAttribute(id: Id): Promise<CategoryAttributeVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get'
  })
  return unwrapResponse<CategoryAttributeVO>(response)
}

// ---------------------------------------------------------------- 维护

export async function createCategoryAttribute(data: CategoryAttributeUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      categoryId: requireCategoryId(data.categoryId),
      fieldCode: (data.fieldCode ?? '').trim(),
      fieldName: (data.fieldName ?? '').trim(),
      fieldType: trimText(data.fieldType),
      isRequired: data.isRequired ?? 0,
      isVisible: data.isVisible ?? 1,
      validationConfig: trimText(data.validationConfig),
      defaultValue: trimText(data.defaultValue),
      priorityLevel: trimText(data.priorityLevel) ?? 'CATEGORY'
    },
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateCategoryAttribute(
  id: Id,
  data: CategoryAttributeUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: {
      categoryId: trimText(data.categoryId),
      fieldCode: (data.fieldCode ?? '').trim(),
      fieldName: (data.fieldName ?? '').trim(),
      fieldType: trimText(data.fieldType),
      isRequired: data.isRequired ?? 0,
      isVisible: data.isVisible ?? 1,
      validationConfig: trimText(data.validationConfig),
      defaultValue: trimText(data.defaultValue),
      priorityLevel: trimText(data.priorityLevel) ?? 'CATEGORY'
    },
    headers: idempotentHeaders()
  })
}

export async function changeCategoryAttributeStatus(
  id: Id,
  data: CategoryAttributeStatusPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/status`,
    method: 'post',
    data: {
      targetStatus: data.targetStatus,
      changeReason: trimText(data.changeReason)
    },
    headers: idempotentHeaders()
  })
}
