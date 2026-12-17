import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ExpenseBudgetAdjustmentActionPayload,
  ExpenseBudgetAdjustmentQuery,
  ExpenseBudgetAdjustmentUpsertPayload,
  ExpenseBudgetAdjustmentVO
} from '@/types/gad/expense/budget/budget-adjustment'

/**
 * GAD-10 行政费用预算调整 API（`/gad/expense/budget-adjustment`）。
 *
 * - 列表/详情按 companyId 隔离且公司必填；详情 `GET /{id}?companyId=`；
 * - 新增/修改仅 DRAFT 可改，adjustmentNo 由系统生成不允许提交；修改返回空；
 * - 确认/取消仅返回空结果，确认要求复核人不得与创建人相同；
 * - 所有写接口强制校验 Idempotency-Key，每次调用生成新 UUID。
 */

const BASE_URL = '/gad/expense/budget-adjustment'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，预算调整单必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-expense-budget-adjustment-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function trimToNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function trimToUndefined(value?: string | null): string | undefined {
  const text = (value ?? '').trim()
  return text === '' ? undefined : text
}

function optionalId(value?: Id | null): string | null {
  const text = value === null || value === undefined ? '' : String(value).trim()
  return text === '' ? null : text
}

function optionalIdParam(value?: Id | null): string | undefined {
  const text = optionalId(value)
  return text === null ? undefined : text
}

function decimalOrNull(value?: string | number | null): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text === '' ? null : text
}

function adjustmentBody(data: ExpenseBudgetAdjustmentUpsertPayload): Record<string, unknown> {
  const adjustmentType = (data.adjustmentType ?? '').trim().toUpperCase()
  const isTransfer = adjustmentType === 'TRANSFER'
  return {
    companyId: requireCompany(data.companyId),
    budgetId: optionalId(data.budgetId),
    adjustmentType,
    adjustmentAmount: decimalOrNull(data.adjustmentAmount),
    currencyCode: trimToNull(data.currencyCode)?.toUpperCase() ?? null,
    sourceBudgetId: isTransfer ? optionalId(data.sourceBudgetId) : null,
    targetBudgetId: isTransfer ? optionalId(data.targetBudgetId) : null,
    adjustmentReason: trimToNull(data.adjustmentReason),
    reason: trimToNull(data.reason)
  }
}

export async function listExpenseBudgetAdjustments(
  query: ExpenseBudgetAdjustmentQuery
): Promise<PageResult<ExpenseBudgetAdjustmentVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: trimToUndefined(query.keyword),
      budgetId: optionalIdParam(query.budgetId),
      adjustmentType: trimToUndefined(query.adjustmentType)?.toUpperCase(),
      adjustmentStatus: trimToUndefined(query.adjustmentStatus)?.toUpperCase(),
      sourceBudgetId: optionalIdParam(query.sourceBudgetId),
      targetBudgetId: optionalIdParam(query.targetBudgetId)
    }
  })
  return normalizePage<ExpenseBudgetAdjustmentVO>(unwrapResponse<unknown>(response))
}

export async function getExpenseBudgetAdjustment(
  id: Id,
  companyId: Id
): Promise<ExpenseBudgetAdjustmentVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ExpenseBudgetAdjustmentVO>(response)
}

export async function createExpenseBudgetAdjustment(
  data: ExpenseBudgetAdjustmentUpsertPayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    headers: idempotentHeaders(),
    data: adjustmentBody(data)
  })
  return unwrapResponse<string>(response)
}

export async function updateExpenseBudgetAdjustment(
  id: Id,
  data: ExpenseBudgetAdjustmentUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    headers: idempotentHeaders(),
    data: adjustmentBody(data)
  })
}

export async function confirmExpenseBudgetAdjustment(
  id: Id,
  data: ExpenseBudgetAdjustmentActionPayload
): Promise<void> {
  const companyId = requireCompany(data.companyId)
  const reason = trimToNull(data.reason)
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    headers: idempotentHeaders(),
    params: { companyId, reason: reason ?? undefined },
    data: { companyId, reason }
  })
}

export async function cancelExpenseBudgetAdjustment(
  id: Id,
  data: ExpenseBudgetAdjustmentActionPayload
): Promise<void> {
  const companyId = requireCompany(data.companyId)
  const reason = trimToNull(data.reason)
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    headers: idempotentHeaders(),
    params: { companyId, reason: reason ?? undefined },
    data: { companyId, reason }
  })
}
