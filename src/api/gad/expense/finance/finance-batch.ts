import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ExpenseFinanceBatchActionPayload,
  ExpenseFinanceBatchQuery,
  ExpenseFinanceBatchResultPayload,
  ExpenseFinanceBatchUpsertPayload,
  ExpenseFinanceBatchVO
} from '@/types/gad/expense/finance/finance-batch'

/**
 * GAD-10 财务交接批次 API（`/gad/expense/finance-batch`）。
 *
 * - 列表/详情按 companyId 隔离且公司必填；详情 `GET /{id}?companyId=`；
 * - 新增返回批次ID、修改仅 CREATED 可改且返回空，batchNo 由系统生成不允许提交；
 * - 校验/发送/取消 `POST /{id}/validate|send|cancel` 返回最新 VO；
 * - 结果回写 `POST /{id}/result` 请求体必填（仅 SENDING 可回写），返回最新 VO；
 * - 所有写接口强制校验 Idempotency-Key，每次调用生成新 UUID。
 */

const BASE_URL = '/gad/expense/finance-batch'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，财务交接批次必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-expense-finance-batch-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function optionalIdParam(value?: Id | null): string | undefined {
  const text = value === null || value === undefined ? '' : String(value).trim()
  return text === '' ? undefined : text
}

function decimalOrNull(value?: string | number | null): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text === '' ? null : text
}

function toDateParam(value?: string | null): string | undefined {
  const text = (value ?? '').trim()
  return text === '' ? undefined : text.slice(0, 10)
}

function toDateBody(value?: string | null): string | null {
  const text = (value ?? '').trim()
  return text === '' ? null : text.slice(0, 10)
}

function toBodyDateTime(value?: string | null): string | null {
  const text = (value ?? '').trim()
  return text === '' ? null : text.replace('T', ' ').slice(0, 19)
}

function batchBody(data: ExpenseFinanceBatchUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    batchDate: toDateBody(data.batchDate),
    accountingPeriod: trimToNull(data.accountingPeriod),
    currencyCode: trimToNull(data.currencyCode)?.toUpperCase() ?? null,
    totalNetAmount: decimalOrNull(data.totalNetAmount),
    totalTaxAmount: decimalOrNull(data.totalTaxAmount),
    totalGrossAmount: decimalOrNull(data.totalGrossAmount),
    reason: trimToNull(data.reason)
  }
}

function actionBody(data: ExpenseFinanceBatchActionPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    reason: trimToNull(data.reason)
  }
}

export async function listExpenseFinanceBatches(
  query: ExpenseFinanceBatchQuery
): Promise<PageResult<ExpenseFinanceBatchVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: trimToUndefined(query.keyword),
      batchStatus: trimToUndefined(query.batchStatus)?.toUpperCase(),
      accountingPeriod: trimToUndefined(query.accountingPeriod),
      currencyCode: trimToUndefined(query.currencyCode)?.toUpperCase(),
      batchDateFrom: toDateParam(query.batchDateFrom),
      batchDateTo: toDateParam(query.batchDateTo)
    }
  })
  return normalizePage<ExpenseFinanceBatchVO>(unwrapResponse<unknown>(response))
}

export async function getExpenseFinanceBatch(
  id: Id,
  companyId: Id
): Promise<ExpenseFinanceBatchVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ExpenseFinanceBatchVO>(response)
}

export async function createExpenseFinanceBatch(
  data: ExpenseFinanceBatchUpsertPayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    headers: idempotentHeaders(),
    data: batchBody(data)
  })
  return unwrapResponse<string>(response)
}

export async function updateExpenseFinanceBatch(
  id: Id,
  data: ExpenseFinanceBatchUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    headers: idempotentHeaders(),
    data: batchBody(data)
  })
}

export async function validateExpenseFinanceBatch(
  id: Id,
  data: ExpenseFinanceBatchActionPayload
): Promise<ExpenseFinanceBatchVO> {
  const body = actionBody(data)
  const companyId = String(body.companyId)
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/validate`,
    method: 'post',
    headers: idempotentHeaders(),
    params: {
      companyId,
      reason: trimToUndefined(data.reason)
    },
    data: body
  })
  return unwrapResponse<ExpenseFinanceBatchVO>(response)
}

export async function sendExpenseFinanceBatch(
  id: Id,
  data: ExpenseFinanceBatchActionPayload
): Promise<ExpenseFinanceBatchVO> {
  const body = actionBody(data)
  const companyId = String(body.companyId)
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/send`,
    method: 'post',
    headers: idempotentHeaders(),
    params: {
      companyId,
      reason: trimToUndefined(data.reason)
    },
    data: body
  })
  return unwrapResponse<ExpenseFinanceBatchVO>(response)
}

export async function markExpenseFinanceBatchResult(
  id: Id,
  data: ExpenseFinanceBatchResultPayload
): Promise<ExpenseFinanceBatchVO> {
  const companyId = requireCompany(data.companyId)
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/result`,
    method: 'post',
    headers: idempotentHeaders(),
    params: { companyId },
    data: {
      companyId,
      batchStatus: (data.batchStatus ?? '').trim().toUpperCase(),
      externalBatchId: trimToNull(data.externalBatchId),
      externalResult: trimToNull(data.externalResult),
      errorMessage: trimToNull(data.errorMessage),
      completedAt: toBodyDateTime(data.completedAt),
      reason: trimToNull(data.reason)
    }
  })
  return unwrapResponse<ExpenseFinanceBatchVO>(response)
}

export async function cancelExpenseFinanceBatch(
  id: Id,
  data: ExpenseFinanceBatchActionPayload
): Promise<ExpenseFinanceBatchVO> {
  const body = actionBody(data)
  const companyId = String(body.companyId)
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    headers: idempotentHeaders(),
    params: {
      companyId,
      reason: trimToUndefined(data.reason)
    },
    data: body
  })
  return unwrapResponse<ExpenseFinanceBatchVO>(response)
}
