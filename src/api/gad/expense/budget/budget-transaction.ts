import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ExpenseBudgetTransactionCreatePayload,
  ExpenseBudgetTransactionQuery,
  ExpenseBudgetTransactionVO
} from '@/types/gad/expense/budget/budget-transaction'

/**
 * GAD-10 行政费用预算流水 API（`/gad/expense/budget-transaction`）。
 *
 * - 列表/详情按 companyId 隔离且公司必填；详情 `GET /{id}?companyId=`；
 * - 流水登记 `POST /` 同时要求请求头 Idempotency-Key 与请求体 idempotencyKey 一致，
 *   每次调用生成同一个新 UUID 写入两处；transactionNo 由系统生成不允许提交；
 * - 查询日期为 LocalDate（yyyy-MM-dd），流水发生时间为 LocalDateTime（yyyy-MM-dd HH:mm:ss）。
 */

const BASE_URL = '/gad/expense/budget-transaction'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，预算流水必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-expense-budget-transaction-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function toBodyDateTime(value?: string | null): string | null {
  const text = (value ?? '').trim()
  return text === '' ? null : text.replace('T', ' ').slice(0, 19)
}

function toDateParam(value?: string | null): string | undefined {
  const text = (value ?? '').trim()
  return text === '' ? undefined : text.slice(0, 10)
}

export async function listExpenseBudgetTransactions(
  query: ExpenseBudgetTransactionQuery
): Promise<PageResult<ExpenseBudgetTransactionVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      budgetId: optionalIdParam(query.budgetId),
      transactionType: trimToUndefined(query.transactionType)?.toUpperCase(),
      sourceBusinessType: trimToUndefined(query.sourceBusinessType)?.toUpperCase(),
      sourceBusinessId: optionalIdParam(query.sourceBusinessId),
      keyword: trimToUndefined(query.keyword),
      transactionDateFrom: toDateParam(query.transactionDateFrom),
      transactionDateTo: toDateParam(query.transactionDateTo)
    }
  })
  return normalizePage<ExpenseBudgetTransactionVO>(unwrapResponse<unknown>(response))
}

export async function getExpenseBudgetTransaction(
  id: Id,
  companyId: Id
): Promise<ExpenseBudgetTransactionVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ExpenseBudgetTransactionVO>(response)
}

export async function createExpenseBudgetTransaction(
  data: ExpenseBudgetTransactionCreatePayload
): Promise<string> {
  const companyId = requireCompany(data.companyId)
  const idempotencyKey = newIdempotencyKey()
  const response = await request({
    url: BASE_URL,
    method: 'post',
    headers: { 'Idempotency-Key': idempotencyKey },
    data: {
      companyId,
      budgetId: optionalId(data.budgetId),
      transactionType: (data.transactionType ?? '').trim().toUpperCase(),
      sourceBusinessType: trimToNull(data.sourceBusinessType)?.toUpperCase() ?? null,
      sourceBusinessId: optionalId(data.sourceBusinessId),
      sourceLineId: optionalId(data.sourceLineId),
      transactionAmount: decimalOrNull(data.transactionAmount),
      currencyCode: trimToNull(data.currencyCode)?.toUpperCase() ?? null,
      transactionDate: toBodyDateTime(data.transactionDate),
      idempotencyKey,
      remark: trimToNull(data.remark)
    }
  })
  return unwrapResponse<string>(response)
}
