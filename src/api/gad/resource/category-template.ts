import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  CategoryTemplateQuery,
  CategoryTemplateStatusPayload,
  CategoryTemplateUpsertPayload,
  CategoryTemplateVO
} from '@/types/gad/resource/category-template'

/**
 * GAD-03 资源分类模板绑定 API（`/gad/resource/category-template`）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /、PUT /{id}、POST /{id}/status；
 * - 写接口均声明 Idempotency-Key，每次请求生成新 UUID；
 * - 生效起止时间按 LocalDateTime 传输（东八区本地时间 YYYY-MM-DD HH:mm:ss）。
 */

const BASE_URL = '/gad/resource/category-template'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function trimText(value?: string | null): string | null {
  const text = (value ?? '').trim()
  return text === '' ? null : text
}

function requireId(value: Id | null | undefined, label: string): string {
  const text = value === null || value === undefined ? '' : String(value).trim()
  if (text === '') {
    throw new Error(`缺少${label}`)
  }
  return text
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-resource-category-template-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listCategoryTemplates(
  query: CategoryTemplateQuery
): Promise<PageResult<CategoryTemplateVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      categoryId: trimText(query.categoryId) ?? undefined,
      templateId: trimText(query.templateId) ?? undefined,
      bindingScope: trimText(query.bindingScope) ?? undefined,
      status: trimText(query.status) ?? undefined
    }
  })
  return normalizePage<CategoryTemplateVO>(unwrapResponse<unknown>(response))
}

export async function getCategoryTemplate(id: Id): Promise<CategoryTemplateVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get'
  })
  return unwrapResponse<CategoryTemplateVO>(response)
}

// ---------------------------------------------------------------- 维护

export async function createCategoryTemplate(data: CategoryTemplateUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      categoryId: requireId(data.categoryId, '资源分类ID'),
      templateId: requireId(data.templateId, '属性模板ID'),
      bindingScope: trimText(data.bindingScope) ?? 'DEFAULT',
      sortOrder: data.sortOrder ?? 0,
      effectiveFrom: trimText(data.effectiveFrom),
      effectiveTo: trimText(data.effectiveTo)
    },
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateCategoryTemplate(
  id: Id,
  data: CategoryTemplateUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: {
      categoryId: requireId(data.categoryId, '资源分类ID'),
      templateId: requireId(data.templateId, '属性模板ID'),
      bindingScope: trimText(data.bindingScope) ?? 'DEFAULT',
      sortOrder: data.sortOrder ?? 0,
      effectiveFrom: trimText(data.effectiveFrom),
      effectiveTo: trimText(data.effectiveTo)
    },
    headers: idempotentHeaders()
  })
}

export async function changeCategoryTemplateStatus(
  id: Id,
  data: CategoryTemplateStatusPayload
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
