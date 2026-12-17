import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ExpenseExceptionActionPayload,
  ExpenseExceptionCreatePayload,
  ExpenseExceptionHandlePayload,
  ExpenseExceptionQuery,
  ExpenseExceptionResolvePayload,
  ExpenseExceptionVO
} from '@/types/gad/expense/finance/exception'

/**
 * GAD-10 行政费用异常 API（`/gad/expense/exception`）。
 *
 * - 列表/详情按 companyId 隔离且公司必填；详情 `GET /{id}?companyId=`；
 * - 新增 `POST /` 返回异常记录ID，exceptionNo 由系统生成不允许提交；
 * - 开始处理 `POST /{id}/handle` 可指派责任人；解决 `POST /{id}/resolve` 请求体必填；
 * - 关闭 `POST /{id}/close` 请求体仅需 companyId/reason；三个动作均返回最新 VO；
 * - 所有写接口强制校验 Idempotency-Key，每次调用生成新 UUID。
 */

const BASE_URL = '/gad/expense/exception'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，行政费用异常必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-expense-exception-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

export async function listExpenseExceptions(
  query: ExpenseExceptionQuery
): Promise<PageResult<ExpenseExceptionVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: trimToUndefined(query.keyword),
      exceptionType: trimToUndefined(query.exceptionType)?.toUpperCase(),
      severity: trimToUndefined(query.severity)?.toUpperCase(),
      businessType: trimToUndefined(query.businessType)?.toUpperCase(),
      exceptionStatus: trimToUndefined(query.exceptionStatus)?.toUpperCase(),
      assignedEmployeeId: optionalIdParam(query.assignedEmployeeId)
    }
  })
  return normalizePage<ExpenseExceptionVO>(unwrapResponse<unknown>(response))
}

export async function getExpenseException(
  id: Id,
  companyId: Id
): Promise<ExpenseExceptionVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ExpenseExceptionVO>(response)
}

export async function createExpenseException(
  data: ExpenseExceptionCreatePayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    headers: idempotentHeaders(),
    data: {
      companyId: requireCompany(data.companyId),
      exceptionType: (data.exceptionType ?? '').trim().toUpperCase(),
      severity: trimToNull(data.severity)?.toUpperCase() ?? null,
      businessType: (data.businessType ?? '').trim().toUpperCase(),
      businessId: optionalId(data.businessId),
      exceptionDescription: trimToNull(data.exceptionDescription),
      assignedEmployeeId: optionalId(data.assignedEmployeeId),
      reason: trimToNull(data.reason)
    }
  })
  return unwrapResponse<string>(response)
}

export async function handleExpenseException(
  id: Id,
  data: ExpenseExceptionHandlePayload
): Promise<ExpenseExceptionVO> {
  const companyId = requireCompany(data.companyId)
  const reason = trimToNull(data.reason)
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/handle`,
    method: 'post',
    headers: idempotentHeaders(),
    params: {
      companyId,
      reason: reason ?? undefined
    },
    data: {
      companyId,
      assignedEmployeeId: optionalId(data.assignedEmployeeId),
      reason
    }
  })
  return unwrapResponse<ExpenseExceptionVO>(response)
}

export async function resolveExpenseException(
  id: Id,
  data: ExpenseExceptionResolvePayload
): Promise<ExpenseExceptionVO> {
  const companyId = requireCompany(data.companyId)
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/resolve`,
    method: 'post',
    headers: idempotentHeaders(),
    params: { companyId },
    data: {
      companyId,
      exceptionStatus: (data.exceptionStatus ?? '').trim().toUpperCase(),
      resolution: trimToNull(data.resolution),
      reason: trimToNull(data.reason)
    }
  })
  return unwrapResponse<ExpenseExceptionVO>(response)
}

export async function closeExpenseException(
  id: Id,
  data: ExpenseExceptionActionPayload
): Promise<ExpenseExceptionVO> {
  const companyId = requireCompany(data.companyId)
  const reason = trimToNull(data.reason)
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/close`,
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
  return unwrapResponse<ExpenseExceptionVO>(response)
}
