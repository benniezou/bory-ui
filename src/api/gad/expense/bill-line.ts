import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  ExpenseBillLineItemPayload,
  ExpenseBillLineQuery,
  ExpenseBillLineReplacePayload,
  ExpenseBillLineUpsertPayload,
  ExpenseBillLineVO
} from '@/types/gad/expense/bill-line'
import type { PageResult } from '@/types/gad/common/api'

/**
 * GAD-10 费用单明细 API（`ExpenseBillLineController`，基路径 `/gad/expense/bill-line`）。
 *
 * - 列表接口必须提供所属费用单 expenseId；仅草稿(DRAFT)费用单允许增改删/整体替换；
 * - 明细变更后后端自动重算费用单净额/税额/含税额合计；整体替换返回行数；
 * - 所有写接口（含 DELETE）均携带生成的 Idempotency-Key。
 */

const BASE_URL = '/gad/expense/bill-line'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，无法访问费用单明细接口')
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

function optionalPositiveInt(value?: number | null): number | null {
  if (value === null || value === undefined) return null
  const num = Number(value)
  if (!Number.isFinite(num)) return null
  return Math.trunc(num)
}

function newIdempotencyKey(): string {
  const cryptoObj = globalThis.crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-ebl-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listBillLines(
  query: ExpenseBillLineQuery
): Promise<PageResult<ExpenseBillLineVO>> {
  const companyId = requireCompany(query.companyId)
  const expenseId = requireId(query.expenseId, '费用单ID')
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      expenseId,
      expenseCategoryId: optionalId(query.expenseCategoryId),
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<ExpenseBillLineVO>(unwrapResponse<unknown>(response))
}

export async function getBillLine(id: Id, companyId: Id): Promise<ExpenseBillLineVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ExpenseBillLineVO>(response)
}

// ---------------------------------------------------------------- 维护

function buildLineBody(item: ExpenseBillLineItemPayload): Record<string, unknown> {
  return {
    lineNo: optionalPositiveInt(item.lineNo),
    sourceLineId: nullableId(item.sourceLineId),
    lineDescription: (item.lineDescription ?? '').trim(),
    expenseCategoryId: requireId(item.expenseCategoryId, '费用分类ID'),
    quantity: optionalNumber(item.quantity),
    unitCode: textOrNull(item.unitCode),
    unitPrice: optionalNumber(item.unitPrice),
    netAmount: optionalNumber(item.netAmount),
    taxRate: optionalNumber(item.taxRate),
    taxAmount: optionalNumber(item.taxAmount),
    grossAmount: optionalNumber(item.grossAmount),
    departmentId: nullableId(item.departmentId),
    costCenterCode: textOrNull(item.costCenterCode),
    projectCode: textOrNull(item.projectCode),
    remark: textOrNull(item.remark),
    reason: textOrNull(item.reason)
  }
}

export async function addBillLine(data: ExpenseBillLineUpsertPayload): Promise<string> {
  const companyId = requireCompany(data.companyId)
  const expenseId = requireId(data.expenseId, '费用单ID')
  const response = await request({
    url: BASE_URL,
    method: 'post',
    headers: idempotentHeaders(),
    data: {
      companyId,
      expenseId,
      ...buildLineBody(data)
    }
  })
  return unwrapResponse<string>(response)
}

export async function updateBillLine(id: Id, data: ExpenseBillLineUpsertPayload): Promise<void> {
  const companyId = requireCompany(data.companyId)
  const expenseId = requireId(data.expenseId, '费用单ID')
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    headers: idempotentHeaders(),
    data: {
      companyId,
      expenseId,
      ...buildLineBody(data)
    }
  })
  unwrapResponse<unknown>(response)
}

export async function deleteBillLine(id: Id, companyId: Id): Promise<void> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'delete',
    headers: idempotentHeaders(),
    params: { companyId: requireCompany(companyId) }
  })
  unwrapResponse<unknown>(response)
}

export async function replaceBillLines(data: ExpenseBillLineReplacePayload): Promise<number> {
  const companyId = requireCompany(data.companyId)
  const expenseId = requireId(data.expenseId, '费用单ID')
  const items = data.items.map((item: ExpenseBillLineItemPayload) => buildLineBody(item))
  const response = await request({
    url: `${BASE_URL}/replace`,
    method: 'post',
    headers: idempotentHeaders(),
    data: {
      companyId,
      expenseId,
      items,
      reason: textOrNull(data.reason)
    }
  })
  return unwrapResponse<number>(response)
}
