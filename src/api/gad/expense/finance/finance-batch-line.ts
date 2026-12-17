import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ExpenseFinanceBatchLineAddPayload,
  ExpenseFinanceBatchLineQuery,
  ExpenseFinanceBatchLineRemovePayload,
  ExpenseFinanceBatchLineResultPayload,
  ExpenseFinanceBatchLineVO
} from '@/types/gad/expense/finance/finance-batch-line'

/**
 * GAD-10 财务交接明细 API（`/gad/expense/finance-batch-line`）。
 *
 * - 列表必须指定 batchId（后端强制），`GET /list` 其余条件按 companyId 隔离；
 * - 新增 `POST /` 返回明细ID；移除 `DELETE /{id}?companyId=&reason=` 仅 PENDING 可移除；
 * - 结果回写 `POST /{id}/result` 请求体必填（仅 SENDING 批次可回写），返回最新 VO；
 * - 所有写接口强制校验 Idempotency-Key，每次调用生成新 UUID。
 */

const BASE_URL = '/gad/expense/finance-batch-line'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，财务交接明细必须按公司隔离操作')
  }
  return value
}

function requireId(value: Id | null | undefined, message: string): string {
  const text = value === null || value === undefined ? '' : String(value).trim()
  if (text === '') {
    throw new Error(message)
  }
  return text
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-expense-finance-batch-line-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function toBodyDateTime(value?: string | null): string | null {
  const text = (value ?? '').trim()
  return text === '' ? null : text.replace('T', ' ').slice(0, 19)
}

export async function listExpenseFinanceBatchLines(
  query: ExpenseFinanceBatchLineQuery
): Promise<PageResult<ExpenseFinanceBatchLineVO>> {
  const companyId = requireCompany(query.companyId)
  const batchId = requireId(query.batchId, '请先指定交接批次ID')
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      batchId,
      expenseId: optionalIdParam(query.expenseId),
      lineStatus: trimToUndefined(query.lineStatus)?.toUpperCase(),
      keyword: trimToUndefined(query.keyword)
    }
  })
  return normalizePage<ExpenseFinanceBatchLineVO>(unwrapResponse<unknown>(response))
}

export async function getExpenseFinanceBatchLine(
  id: Id,
  companyId: Id
): Promise<ExpenseFinanceBatchLineVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ExpenseFinanceBatchLineVO>(response)
}

export async function addExpenseFinanceBatchLine(
  data: ExpenseFinanceBatchLineAddPayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    headers: idempotentHeaders(),
    data: {
      companyId: requireCompany(data.companyId),
      batchId: optionalId(data.batchId),
      expenseId: optionalId(data.expenseId),
      expenseNoSnapshot: trimToNull(data.expenseNoSnapshot),
      lineAmount: decimalOrNull(data.lineAmount),
      currencyCode: trimToNull(data.currencyCode)?.toUpperCase() ?? null,
      reason: trimToNull(data.reason)
    }
  })
  return unwrapResponse<string>(response)
}

export async function removeExpenseFinanceBatchLine(
  id: Id,
  data: ExpenseFinanceBatchLineRemovePayload
): Promise<void> {
  const companyId = requireCompany(data.companyId)
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'delete',
    headers: idempotentHeaders(),
    params: {
      companyId,
      reason: trimToUndefined(data.reason)
    }
  })
}

export async function markExpenseFinanceBatchLineResult(
  id: Id,
  data: ExpenseFinanceBatchLineResultPayload
): Promise<ExpenseFinanceBatchLineVO> {
  const companyId = requireCompany(data.companyId)
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/result`,
    method: 'post',
    headers: idempotentHeaders(),
    params: { companyId },
    data: {
      companyId,
      lineStatus: (data.lineStatus ?? '').trim().toUpperCase(),
      externalDocumentNo: trimToNull(data.externalDocumentNo),
      errorCode: trimToNull(data.errorCode),
      errorMessage: trimToNull(data.errorMessage),
      processedAt: toBodyDateTime(data.processedAt),
      reason: trimToNull(data.reason)
    }
  })
  return unwrapResponse<ExpenseFinanceBatchLineVO>(response)
}
