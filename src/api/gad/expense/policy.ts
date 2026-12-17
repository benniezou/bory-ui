import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  ExpensePolicyQuery,
  ExpensePolicyStatusPayload,
  ExpensePolicyUpsertPayload,
  ExpensePolicyVO,
  ExpensePolicyVersionPayload
} from '@/types/gad/expense/policy'
import type { PageResult } from '@/types/gad/common/api'

/**
 * GAD-10 费用政策 API（`ExpensePolicyController`，基路径 `/gad/expense/policy`）。
 *
 * - 状态机：DRAFT→ACTIVE；ACTIVE→INACTIVE；INACTIVE→ACTIVE；仅 DRAFT 可编辑；
 * - 编辑必须携带当前 policyVersion 作为乐观版本校验；policyCode 不可变更；
 * - 升级新版本仅允许 ACTIVE/INACTIVE，复制当前政策生成 policyVersion+1 的 DRAFT 并返回新 ID；
 * - 所有写接口均携带生成的 Idempotency-Key（状态变更兼容 query + body 合并）。
 */

const BASE_URL = '/gad/expense/policy'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，无法访问费用政策接口')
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

function nullableFlag(value?: number | null): number | null {
  const num = optionalNumber(value)
  return num === null ? null : Math.trunc(num)
}

function optionalPositiveInt(value?: number | null): number | null {
  if (value === null || value === undefined) return null
  const num = Number(value)
  if (!Number.isFinite(num)) return null
  return Math.trunc(num)
}

function dateOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim().slice(0, 10)
  return text === '' ? null : text
}

function newIdempotencyKey(): string {
  const cryptoObj = globalThis.crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-epol-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

export async function listExpensePolicies(
  query: ExpensePolicyQuery
): Promise<PageResult<ExpensePolicyVO>> {
  const companyId = requireCompany(query.companyId)
  const policyVersion = optionalPositiveInt(query.policyVersion)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword?.trim() || undefined,
      categoryId: optionalId(query.categoryId),
      sourceDomain: query.sourceDomain?.trim() || undefined,
      status: query.status?.trim() || undefined,
      policyVersion: policyVersion !== null && policyVersion > 0 ? policyVersion : undefined
    }
  })
  return normalizePage<ExpensePolicyVO>(unwrapResponse<unknown>(response))
}

export async function getExpensePolicy(id: Id, companyId: Id): Promise<ExpensePolicyVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ExpensePolicyVO>(response)
}

function buildUpsertBody(data: ExpensePolicyUpsertPayload): Record<string, unknown> {
  const companyId = requireCompany(data.companyId)
  const currencyCode = textOrNull(data.currencyCode)
  return {
    companyId,
    policyCode: requireId(data.policyCode, '费用政策编码'),
    policyName: data.policyName.trim(),
    categoryId: nullableId(data.categoryId),
    sourceDomain: textOrNull(data.sourceDomain),
    maxAmount: optionalNumber(data.maxAmount),
    currencyCode: currencyCode === null ? null : currencyCode.toUpperCase(),
    requiresInvoice: nullableFlag(data.requiresInvoice),
    requiresReview: nullableFlag(data.requiresReview),
    allowOverBudget: nullableFlag(data.allowOverBudget),
    effectiveFrom: dateOrNull(data.effectiveFrom),
    effectiveTo: dateOrNull(data.effectiveTo),
    policyVersion: optionalPositiveInt(data.policyVersion),
    policyDescription: textOrNull(data.policyDescription),
    reason: textOrNull(data.reason)
  }
}

export async function createExpensePolicy(data: ExpensePolicyUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    headers: idempotentHeaders(),
    data: buildUpsertBody(data)
  })
  return unwrapResponse<string>(response)
}

export async function updateExpensePolicy(id: Id, data: ExpensePolicyUpsertPayload): Promise<void> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    headers: idempotentHeaders(),
    data: buildUpsertBody(data)
  })
  unwrapResponse<unknown>(response)
}

export async function changeExpensePolicyStatus(
  payload: ExpensePolicyStatusPayload
): Promise<void> {
  const companyId = requireCompany(payload.companyId)
  const status = payload.status.trim().toUpperCase()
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

export async function newExpensePolicyVersion(
  payload: ExpensePolicyVersionPayload
): Promise<string> {
  const companyId = requireCompany(payload.companyId)
  const reason = textOrNull(payload.reason)
  const response = await request({
    url: `${BASE_URL}/${idPath(payload.id)}/new-version`,
    method: 'post',
    headers: idempotentHeaders(),
    params: {
      companyId,
      reason: reason ?? undefined
    },
    data: {
      companyId,
      reason
    }
  })
  return unwrapResponse<string>(response)
}
