import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  AllocationPreviewItemPayload,
  AllocationRulePreviewPayload,
  AllocationRulePreviewVO,
  AllocationRuleQuery,
  AllocationRuleStatusPayload,
  AllocationRuleUpsertPayload,
  AllocationRuleVO,
  AllocationRuleVersionPayload
} from '@/types/gad/expense/allocation-rule'
import type { PageResult } from '@/types/gad/common/api'

/**
 * GAD-10 费用分摊规则 API（`ExpenseAllocationRuleController`，基路径 `/gad/expense/allocation-rule`）。
 *
 * - 状态机：DRAFT→ACTIVE/INACTIVE；ACTIVE→INACTIVE；INACTIVE→ACTIVE；仅 DRAFT 可改；
 * - 版本升级仅允许 ACTIVE/INACTIVE，生成 ruleVersion+1 的 DRAFT 记录并返回新 ID；
 * - 试算预览为只读 POST，控制器未声明 Idempotency-Key；其余写接口均携带生成的 Idempotency-Key；
 * - 写请求字符串去空白、空串转 null，金额/比例按后端 BigDecimal 以 number 提交。
 */

const BASE_URL = '/gad/expense/allocation-rule'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，无法访问费用分摊规则接口')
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

function optionalId(value?: Id | null): string | undefined {
  if (value === null || value === undefined) return undefined
  const text = String(value).trim()
  return text === '' ? undefined : text
}

function nullableId(value?: Id | null): string | null {
  const text = optionalId(value)
  return text === undefined ? null : text
}

function textOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function optionalNumber(value?: number | null): number | null {
  if (value === null || value === undefined) return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

function dateParam(value?: string | null): string | undefined {
  if (value === null || value === undefined) return undefined
  const text = value.trim().slice(0, 10)
  return text === '' ? undefined : text
}

function nullableDate(value?: string | null): string | null {
  const text = dateParam(value)
  return text === undefined ? null : text
}

function newIdempotencyKey(): string {
  const cryptoObj = globalThis.crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-ear-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listAllocationRules(
  query: AllocationRuleQuery
): Promise<PageResult<AllocationRuleVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword?.trim() || undefined,
      ruleType: query.ruleType?.trim() || undefined,
      ruleStatus: query.ruleStatus?.trim() || undefined,
      expenseCategoryId: optionalId(query.expenseCategoryId),
      sourceDomain: query.sourceDomain?.trim() || undefined
    }
  })
  return normalizePage<AllocationRuleVO>(unwrapResponse<unknown>(response))
}

export async function getAllocationRule(id: Id, companyId: Id): Promise<AllocationRuleVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<AllocationRuleVO>(response)
}

// ---------------------------------------------------------------- 维护

export async function createAllocationRule(data: AllocationRuleUpsertPayload): Promise<string> {
  const companyId = requireCompany(data.companyId)
  const response = await request({
    url: BASE_URL,
    method: 'post',
    headers: idempotentHeaders(),
    data: {
      companyId,
      ruleCode: requireId(data.ruleCode, '分摊规则编码'),
      ruleName: data.ruleName.trim(),
      ruleType: data.ruleType.trim(),
      sourceDomain: textOrNull(data.sourceDomain),
      expenseCategoryId: nullableId(data.expenseCategoryId),
      allocationBasis: textOrNull(data.allocationBasis),
      ruleConfig: textOrNull(data.ruleConfig),
      effectiveFrom: nullableDate(data.effectiveFrom),
      effectiveTo: nullableDate(data.effectiveTo),
      ruleVersion: optionalNumber(data.ruleVersion),
      reason: textOrNull(data.reason)
    }
  })
  return unwrapResponse<string>(response)
}

export async function updateAllocationRule(
  id: Id,
  data: AllocationRuleUpsertPayload
): Promise<void> {
  const companyId = requireCompany(data.companyId)
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    headers: idempotentHeaders(),
    data: {
      companyId,
      ruleCode: requireId(data.ruleCode, '分摊规则编码'),
      ruleName: data.ruleName.trim(),
      ruleType: data.ruleType.trim(),
      sourceDomain: textOrNull(data.sourceDomain),
      expenseCategoryId: nullableId(data.expenseCategoryId),
      allocationBasis: textOrNull(data.allocationBasis),
      ruleConfig: textOrNull(data.ruleConfig),
      effectiveFrom: nullableDate(data.effectiveFrom),
      effectiveTo: nullableDate(data.effectiveTo),
      ruleVersion: optionalNumber(data.ruleVersion),
      reason: textOrNull(data.reason)
    }
  })
  unwrapResponse<unknown>(response)
}

export async function changeAllocationRuleStatus(payload: AllocationRuleStatusPayload): Promise<void> {
  const companyId = requireCompany(payload.companyId)
  const status = payload.status.trim()
  const reason = textOrNull(payload.reason)
  const response = await request({
    url: `${BASE_URL}/${idPath(payload.id)}/status`,
    method: 'post',
    headers: idempotentHeaders(),
    params: {
      companyId,
      status,
      reason: reason ?? undefined
    },
    data: {
      companyId,
      status,
      reason
    }
  })
  unwrapResponse<unknown>(response)
}

export async function createAllocationRuleVersion(
  payload: AllocationRuleVersionPayload
): Promise<string> {
  const companyId = requireCompany(payload.companyId)
  const reason = textOrNull(payload.reason)
  const response = await request({
    url: `${BASE_URL}/${idPath(payload.id)}/version`,
    method: 'post',
    headers: idempotentHeaders(),
    params: {
      companyId,
      reason: reason ?? undefined
    },
    data: {
      companyId,
      ruleName: textOrNull(payload.ruleName),
      ruleType: textOrNull(payload.ruleType),
      sourceDomain: textOrNull(payload.sourceDomain),
      expenseCategoryId: nullableId(payload.expenseCategoryId),
      allocationBasis: textOrNull(payload.allocationBasis),
      ruleConfig: textOrNull(payload.ruleConfig),
      effectiveFrom: nullableDate(payload.effectiveFrom),
      effectiveTo: nullableDate(payload.effectiveTo),
      reason
    }
  })
  return unwrapResponse<string>(response)
}

// ---------------------------------------------------------------- 试算预览（只读，无 Idempotency-Key）

export async function previewAllocationRule(
  payload: AllocationRulePreviewPayload
): Promise<AllocationRulePreviewVO> {
  const companyId = requireCompany(payload.companyId)
  const items = payload.items.map((item: AllocationPreviewItemPayload) => ({
    targetCompanyId: requireId(item.targetCompanyId, '承担公司ID'),
    targetDepartmentId: nullableId(item.targetDepartmentId),
    targetCostCenter: textOrNull(item.targetCostCenter),
    targetProjectCode: textOrNull(item.targetProjectCode),
    basisValue: optionalNumber(item.basisValue),
    ratio: optionalNumber(item.ratio)
  }))
  const response = await request({
    url: `${BASE_URL}/${idPath(payload.id)}/preview`,
    method: 'post',
    params: { companyId },
    data: {
      companyId,
      totalAmount: payload.totalAmount,
      items
    }
  })
  return unwrapResponse<AllocationRulePreviewVO>(response)
}
