import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  ExpenseCategoryQuery,
  ExpenseCategoryStatusPayload,
  ExpenseCategoryUpsertPayload,
  ExpenseCategoryVO
} from '@/types/gad/expense/category'
import type { PageResult } from '@/types/gad/common/api'

/**
 * GAD-10 费用分类 API（`ExpenseCategoryController`，基路径 `/gad/expense/category`）。
 *
 * - 创建默认 ACTIVE（不传 status）；更新时 categoryCode/status 不可变更（status 请走 /status）；
 * - 启停通过 /status（ACTIVE↔INACTIVE），被引用分类停用时后端拒绝；
 * - 所有写接口均携带生成的 Idempotency-Key（状态变更兼容 query + body 合并）。
 */

const BASE_URL = '/gad/expense/category'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，无法访问费用分类接口')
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

function newIdempotencyKey(): string {
  const cryptoObj = globalThis.crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-ecat-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

export async function listExpenseCategories(
  query: ExpenseCategoryQuery
): Promise<PageResult<ExpenseCategoryVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword?.trim() || undefined,
      parentId: optionalId(query.parentId),
      expenseNature: query.expenseNature?.trim() || undefined,
      status: query.status?.trim() || undefined
    }
  })
  return normalizePage<ExpenseCategoryVO>(unwrapResponse<unknown>(response))
}

export async function getExpenseCategory(id: Id, companyId: Id): Promise<ExpenseCategoryVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ExpenseCategoryVO>(response)
}

function buildUpsertBody(data: ExpenseCategoryUpsertPayload): Record<string, unknown> {
  const companyId = requireCompany(data.companyId)
  return {
    companyId,
    categoryCode: requireId(data.categoryCode, '费用分类编码'),
    categoryName: data.categoryName.trim(),
    parentId: nullableId(data.parentId),
    expenseNature: textOrNull(data.expenseNature),
    defaultTaxRate: optionalNumber(data.defaultTaxRate),
    requiresInvoice: nullableFlag(data.requiresInvoice),
    requiresBudget: nullableFlag(data.requiresBudget),
    sortOrder: nullableFlag(data.sortOrder),
    remark: textOrNull(data.remark),
    reason: textOrNull(data.reason)
  }
}

export async function createExpenseCategory(data: ExpenseCategoryUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    headers: idempotentHeaders(),
    data: buildUpsertBody(data)
  })
  return unwrapResponse<string>(response)
}

export async function updateExpenseCategory(
  id: Id,
  data: ExpenseCategoryUpsertPayload
): Promise<void> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    headers: idempotentHeaders(),
    data: buildUpsertBody(data)
  })
  unwrapResponse<unknown>(response)
}

export async function changeExpenseCategoryStatus(
  payload: ExpenseCategoryStatusPayload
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
