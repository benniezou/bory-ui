import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  CategoryRuleHistoryVO,
  CategoryRuleQuery,
  CategoryRuleStatusPayload,
  CategoryRuleUpsertPayload,
  CategoryRuleVO
} from '@/types/gad/resource/category-rule'

/**
 * GAD-03 资源分类规则 API（`/gad/resource/category-rule`）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /、PUT /{id}、POST /{id}/status、GET /{id}/history；
 * - 写接口均声明 Idempotency-Key，每次请求生成新 UUID；
 * - GROUP 级规则 companyId 必须为空；COMPANY 级必须指定公司；
 * - 仅草稿状态允许编辑，更新与状态变更均要求填写变更原因。
 */

const BASE_URL = '/gad/resource/category-rule'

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
    throw new Error('缺少公司上下文，公司级分类规则必须指定公司ID')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-resource-category-rule-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listCategoryRules(
  query: CategoryRuleQuery
): Promise<PageResult<CategoryRuleVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      categoryId: trimText(query.categoryId) ?? undefined,
      ruleType: trimText(query.ruleType) ?? undefined,
      scopeType: trimText(query.scopeType) ?? undefined,
      status: trimText(query.status) ?? undefined,
      companyId: optionalCompany(query.companyId),
      keyword: trimText(query.keyword) ?? undefined
    }
  })
  return normalizePage<CategoryRuleVO>(unwrapResponse<unknown>(response))
}

export async function getCategoryRule(id: Id): Promise<CategoryRuleVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get'
  })
  return unwrapResponse<CategoryRuleVO>(response)
}

export async function listCategoryRuleHistory(id: Id): Promise<CategoryRuleHistoryVO[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/history`,
    method: 'get'
  })
  return normalizeRows<CategoryRuleHistoryVO>(unwrapResponse<unknown>(response))
}

// ---------------------------------------------------------------- 维护

export async function createCategoryRule(data: CategoryRuleUpsertPayload): Promise<string> {
  const scopeType = data.scopeType
  const companyId = scopeType === 'COMPANY' ? requireCompany(data.companyId) : null
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      categoryId: trimText(data.categoryId),
      ruleType: trimText(data.ruleType),
      ruleCode: (data.ruleCode ?? '').trim(),
      ruleName: (data.ruleName ?? '').trim(),
      scopeType,
      companyId,
      priorityLevel: trimText(data.priorityLevel) ?? 'CATEGORY',
      ruleConfig: trimText(data.ruleConfig),
      effectiveFrom: trimText(data.effectiveFrom),
      effectiveTo: trimText(data.effectiveTo),
      changeReason: trimText(data.changeReason),
      impactSnapshot: trimText(data.impactSnapshot)
    },
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateCategoryRule(
  id: Id,
  data: CategoryRuleUpsertPayload
): Promise<void> {
  const scopeType = data.scopeType
  const companyId = scopeType === 'COMPANY' ? requireCompany(data.companyId) : null
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: {
      categoryId: trimText(data.categoryId),
      ruleType: trimText(data.ruleType),
      ruleCode: (data.ruleCode ?? '').trim(),
      ruleName: (data.ruleName ?? '').trim(),
      scopeType,
      companyId,
      priorityLevel: trimText(data.priorityLevel) ?? 'CATEGORY',
      ruleConfig: trimText(data.ruleConfig),
      effectiveFrom: trimText(data.effectiveFrom),
      effectiveTo: trimText(data.effectiveTo),
      changeReason: trimText(data.changeReason),
      impactSnapshot: trimText(data.impactSnapshot)
    },
    headers: idempotentHeaders()
  })
}

export async function changeCategoryRuleStatus(
  id: Id,
  data: CategoryRuleStatusPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/status`,
    method: 'post',
    data: {
      targetStatus: data.targetStatus,
      changeReason: (data.changeReason ?? '').trim(),
      impactSnapshot: trimText(data.impactSnapshot)
    },
    headers: idempotentHeaders()
  })
}
