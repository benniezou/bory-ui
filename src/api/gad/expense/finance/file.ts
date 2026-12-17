import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ExpenseFileBindPayload,
  ExpenseFileQuery,
  ExpenseFileUnbindPayload,
  ExpenseFileVO
} from '@/types/gad/expense/finance/file'

/**
 * GAD-10 费用附件关联 API（`/gad/expense/file`）。
 *
 * - 列表/详情按 companyId 隔离且公司必填；详情 `GET /{id}?companyId=`；
 * - 绑定 `POST /` 返回关联ID：已存在 ACTIVE 关联拒绝，已解绑关联按新分类重新生效；
 * - 解绑 `POST /{id}/unbind?companyId=&reason=` 无请求体，返回最新 VO；
 * - 所有写接口强制校验 Idempotency-Key，每次调用生成新 UUID。
 */

const BASE_URL = '/gad/expense/file'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，费用附件关联必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-expense-file-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

export async function listExpenseFiles(
  query: ExpenseFileQuery
): Promise<PageResult<ExpenseFileVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      expenseId: optionalIdParam(query.expenseId),
      fileCategory: trimToUndefined(query.fileCategory)?.toUpperCase(),
      relationStatus: trimToUndefined(query.relationStatus)?.toUpperCase()
    }
  })
  return normalizePage<ExpenseFileVO>(unwrapResponse<unknown>(response))
}

export async function getExpenseFile(id: Id, companyId: Id): Promise<ExpenseFileVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ExpenseFileVO>(response)
}

export async function bindExpenseFile(data: ExpenseFileBindPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    headers: idempotentHeaders(),
    data: {
      companyId: requireCompany(data.companyId),
      expenseId: optionalId(data.expenseId),
      fileRelationId: optionalId(data.fileRelationId),
      fileCategory: (data.fileCategory ?? '').trim().toUpperCase(),
      reason: trimToNull(data.reason)
    }
  })
  return unwrapResponse<string>(response)
}

export async function unbindExpenseFile(
  id: Id,
  data: ExpenseFileUnbindPayload
): Promise<ExpenseFileVO> {
  const companyId = requireCompany(data.companyId)
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/unbind`,
    method: 'post',
    headers: idempotentHeaders(),
    params: {
      companyId,
      reason: trimToUndefined(data.reason)
    }
  })
  return unwrapResponse<ExpenseFileVO>(response)
}
