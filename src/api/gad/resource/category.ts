import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ResourceCategoryLifecycleVO,
  ResourceCategoryQuery,
  ResourceCategoryRollbackPayload,
  ResourceCategoryStatusPayload,
  ResourceCategoryUpsertPayload,
  ResourceCategoryVersionVO,
  ResourceCategoryVO
} from '@/types/gad/resource/category'

/**
 * GAD-03 办公资源分类配置 API（`/gad/resource/category`）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /、PUT /{id}、POST /{id}/status、
 *   GET /{id}/versions、GET /{id}/lifecycle、POST /{id}/rollback；
 * - 所有写接口声明 Idempotency-Key，每次请求生成新 UUID；
 * - 列表与详情允许按公司过滤（GROUP 级分类不归属公司，COMPANY 级按 companyId 隔离）。
 */

const BASE_URL = '/gad/resource/category'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function trimText(value?: string | null): string | null {
  const text = (value ?? '').trim()
  return text === '' ? null : text
}

function optionalCompany(companyId?: Id | null): string | undefined {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  return value === '' ? undefined : value
}

function requireCompany(companyId?: Id | null): string {
  const value = optionalCompany(companyId)
  if (value === undefined) {
    throw new Error('缺少公司上下文，公司级资源分类必须指定公司ID')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-resource-category-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listResourceCategories(
  query: ResourceCategoryQuery
): Promise<PageResult<ResourceCategoryVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      companyId: optionalCompany(query.companyId),
      parentId: trimText(query.parentId) ?? undefined,
      scopeType: trimText(query.scopeType) ?? undefined,
      status: trimText(query.status) ?? undefined,
      keyword: trimText(query.keyword) ?? undefined
    }
  })
  return normalizePage<ResourceCategoryVO>(unwrapResponse<unknown>(response))
}

export async function getResourceCategory(id: Id, companyId?: Id | null): Promise<ResourceCategoryVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: optionalCompany(companyId) }
  })
  return unwrapResponse<ResourceCategoryVO>(response)
}

export async function listResourceCategoryVersions(
  id: Id,
  companyId?: Id | null
): Promise<ResourceCategoryVersionVO[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/versions`,
    method: 'get',
    params: { companyId: optionalCompany(companyId) }
  })
  return normalizeRows<ResourceCategoryVersionVO>(unwrapResponse<unknown>(response))
}

export async function listResourceCategoryLifecycle(
  id: Id,
  companyId?: Id | null
): Promise<ResourceCategoryLifecycleVO[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/lifecycle`,
    method: 'get',
    params: { companyId: optionalCompany(companyId) }
  })
  return normalizeRows<ResourceCategoryLifecycleVO>(unwrapResponse<unknown>(response))
}

// ---------------------------------------------------------------- 维护

export async function createResourceCategory(data: ResourceCategoryUpsertPayload): Promise<string> {
  const scopeType = data.scopeType
  const companyId = scopeType === 'COMPANY' ? requireCompany(data.companyId) : null
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      parentId: trimText(data.parentId),
      categoryCode: (data.categoryCode ?? '').trim(),
      categoryName: (data.categoryName ?? '').trim(),
      managementModes: data.managementModes,
      defaultMode: trimText(data.defaultMode),
      description: trimText(data.description),
      scopeType,
      companyId,
      sortOrder: data.sortOrder ?? 0
    },
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateResourceCategory(
  id: Id,
  data: ResourceCategoryUpsertPayload
): Promise<void> {
  const scopeType = data.scopeType
  const companyId = scopeType === 'COMPANY' ? requireCompany(data.companyId) : null
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: {
      parentId: trimText(data.parentId),
      categoryCode: (data.categoryCode ?? '').trim(),
      categoryName: (data.categoryName ?? '').trim(),
      managementModes: data.managementModes,
      defaultMode: trimText(data.defaultMode),
      description: trimText(data.description),
      scopeType,
      companyId,
      sortOrder: data.sortOrder ?? 0
    },
    headers: idempotentHeaders()
  })
}

export async function changeResourceCategoryStatus(
  id: Id,
  data: ResourceCategoryStatusPayload,
  companyId?: Id | null
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/status`,
    method: 'post',
    params: { companyId: optionalCompany(companyId) },
    data: {
      targetStatus: data.targetStatus,
      changeReason: trimText(data.changeReason),
      impactSnapshot: trimText(data.impactSnapshot)
    },
    headers: idempotentHeaders()
  })
}

export async function rollbackResourceCategory(
  id: Id,
  data: ResourceCategoryRollbackPayload,
  companyId?: Id | null
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/rollback`,
    method: 'post',
    params: { companyId: optionalCompany(companyId) },
    data: {
      targetVersionNo: data.targetVersionNo,
      actionReason: (data.actionReason ?? '').trim()
    },
    headers: idempotentHeaders()
  })
}
