import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ExpenseBudgetActionPayload,
  ExpenseBudgetQuery,
  ExpenseBudgetStatusPayload,
  ExpenseBudgetUpsertPayload,
  ExpenseBudgetVO
} from '@/types/gad/expense/budget/budget'

/**
 * GAD-10 行政费用预算 API（`/gad/expense/budget`）。
 *
 * - 列表/详情按 companyId 隔离且公司必填；详情 `GET /{id}?companyId=`；
 * - 新增/修改仅 DRAFT 可改，budgetNo 由系统生成不允许提交；修改返回空；
 * - 状态变更 `POST /{id}/status` 与重算 `POST /{id}/recalc` 返回空/最新 VO；
 * - 所有写接口强制校验 Idempotency-Key，每次调用生成新 UUID。
 */

const BASE_URL = '/gad/expense/budget'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，行政费用预算必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-expense-budget-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function budgetBody(data: ExpenseBudgetUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    budgetName: trimToNull(data.budgetName),
    budgetPeriodId: optionalId(data.budgetPeriodId),
    expenseCategoryId: optionalId(data.expenseCategoryId),
    departmentId: optionalId(data.departmentId),
    costCenterCode: trimToNull(data.costCenterCode),
    currencyCode: trimToNull(data.currencyCode)?.toUpperCase() ?? null,
    budgetAmount: decimalOrNull(data.budgetAmount),
    controlMode: trimToNull(data.controlMode)?.toUpperCase() ?? null,
    reason: trimToNull(data.reason)
  }
}

export async function listExpenseBudgets(
  query: ExpenseBudgetQuery
): Promise<PageResult<ExpenseBudgetVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: trimToUndefined(query.keyword),
      budgetPeriodId: optionalIdParam(query.budgetPeriodId),
      expenseCategoryId: optionalIdParam(query.expenseCategoryId),
      departmentId: optionalIdParam(query.departmentId),
      budgetStatus: trimToUndefined(query.budgetStatus)?.toUpperCase(),
      controlMode: trimToUndefined(query.controlMode)?.toUpperCase(),
      currencyCode: trimToUndefined(query.currencyCode)?.toUpperCase()
    }
  })
  return normalizePage<ExpenseBudgetVO>(unwrapResponse<unknown>(response))
}

export async function getExpenseBudget(id: Id, companyId: Id): Promise<ExpenseBudgetVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ExpenseBudgetVO>(response)
}

export async function createExpenseBudget(data: ExpenseBudgetUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    headers: idempotentHeaders(),
    data: budgetBody(data)
  })
  return unwrapResponse<string>(response)
}

export async function updateExpenseBudget(
  id: Id,
  data: ExpenseBudgetUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    headers: idempotentHeaders(),
    data: budgetBody(data)
  })
}

export async function changeExpenseBudgetStatus(
  id: Id,
  data: ExpenseBudgetStatusPayload
): Promise<void> {
  const companyId = requireCompany(data.companyId)
  const status = (data.status ?? '').trim().toUpperCase()
  const reason = trimToNull(data.reason)
  await request({
    url: `${BASE_URL}/${idPath(id)}/status`,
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
}

export async function recalcExpenseBudget(
  id: Id,
  data: ExpenseBudgetActionPayload
): Promise<ExpenseBudgetVO> {
  const companyId = requireCompany(data.companyId)
  const reason = trimToNull(data.reason)
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/recalc`,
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
  return unwrapResponse<ExpenseBudgetVO>(response)
}
