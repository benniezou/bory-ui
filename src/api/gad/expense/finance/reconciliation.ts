import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ExpenseReconciliationActionPayload,
  ExpenseReconciliationCreatePayload,
  ExpenseReconciliationQuery,
  ExpenseReconciliationVO
} from '@/types/gad/expense/finance/reconciliation'

/**
 * GAD-10 财务对账记录 API（`/gad/expense/reconciliation`）。
 *
 * - 列表/详情按 companyId 隔离且公司必填；详情 `GET /{id}?companyId=`；
 * - 新增 `POST /` 返回对账记录ID，reconciliationNo 由系统生成不允许提交；
 * - 确认/关闭 `POST /{id}/confirm|close` 可携带 differenceReason 补录差异原因，返回最新 VO；
 * - 所有写接口强制校验 Idempotency-Key，每次调用生成新 UUID。
 */

const BASE_URL = '/gad/expense/reconciliation'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，财务对账记录必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-expense-reconciliation-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

export async function listExpenseReconciliations(
  query: ExpenseReconciliationQuery
): Promise<PageResult<ExpenseReconciliationVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: trimToUndefined(query.keyword),
      reconciliationType: trimToUndefined(query.reconciliationType)?.toUpperCase(),
      reconciliationResult: trimToUndefined(query.reconciliationResult)?.toUpperCase(),
      reconciliationStatus: trimToUndefined(query.reconciliationStatus)?.toUpperCase(),
      batchId: optionalIdParam(query.batchId),
      accountingPeriod: trimToUndefined(query.accountingPeriod),
      currencyCode: trimToUndefined(query.currencyCode)?.toUpperCase()
    }
  })
  return normalizePage<ExpenseReconciliationVO>(unwrapResponse<unknown>(response))
}

export async function getExpenseReconciliation(
  id: Id,
  companyId: Id
): Promise<ExpenseReconciliationVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ExpenseReconciliationVO>(response)
}

export async function createExpenseReconciliation(
  data: ExpenseReconciliationCreatePayload
): Promise<string> {
  const reconciliationType = (data.reconciliationType ?? '').trim().toUpperCase()
  const response = await request({
    url: BASE_URL,
    method: 'post',
    headers: idempotentHeaders(),
    data: {
      companyId: requireCompany(data.companyId),
      reconciliationType,
      batchId: optionalId(data.batchId),
      accountingPeriod: trimToNull(data.accountingPeriod),
      internalAmount: decimalOrNull(data.internalAmount),
      externalAmount: decimalOrNull(data.externalAmount),
      currencyCode: trimToNull(data.currencyCode)?.toUpperCase() ?? null,
      reconciliationResult: (data.reconciliationResult ?? '').trim().toUpperCase(),
      differenceReason: trimToNull(data.differenceReason),
      reason: trimToNull(data.reason)
    }
  })
  return unwrapResponse<string>(response)
}

async function postReconciliationAction(
  id: Id,
  action: 'confirm' | 'close',
  data: ExpenseReconciliationActionPayload
): Promise<ExpenseReconciliationVO> {
  const companyId = requireCompany(data.companyId)
  const reason = trimToNull(data.reason)
  const differenceReason = trimToNull(data.differenceReason)
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/${action}`,
    method: 'post',
    headers: idempotentHeaders(),
    params: {
      companyId,
      reason: reason ?? undefined
    },
    data: {
      companyId,
      differenceReason,
      reason
    }
  })
  return unwrapResponse<ExpenseReconciliationVO>(response)
}

export async function confirmExpenseReconciliation(
  id: Id,
  data: ExpenseReconciliationActionPayload
): Promise<ExpenseReconciliationVO> {
  return postReconciliationAction(id, 'confirm', data)
}

export async function closeExpenseReconciliation(
  id: Id,
  data: ExpenseReconciliationActionPayload
): Promise<ExpenseReconciliationVO> {
  return postReconciliationAction(id, 'close', data)
}
