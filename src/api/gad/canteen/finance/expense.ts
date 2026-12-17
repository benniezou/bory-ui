/**
 * GAD-07 员工餐厅：餐厅日常费用接口（/gad/canteen/expense）。
 */
import request from '@/utils/request'

import type { PageResult } from '@/types/gad/common/api'
import type {
  CanteenExpenseCancelPayload,
  CanteenExpenseConfirmPayload,
  CanteenExpenseQuery,
  CanteenExpenseUpsertPayload,
  CanteenExpenseVO
} from '@/types/gad/canteen/finance/expense'
import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'

const BASE_URL = '/gad/canteen/expense'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId: Id | null | undefined): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，无法访问餐厅日常费用接口')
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

function optionalId(value: Id | null | undefined): string | undefined {
  if (value === null || value === undefined) return undefined
  const text = String(value).trim()
  return text === '' ? undefined : text
}

function trimOrNull(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function optionalNumber(value: number | null | undefined): number | null {
  if (value === null || value === undefined) return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

function newIdempotencyKey(): string {
  const cryptoObj = globalThis.crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-expense-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function buildUpsertBody(data: CanteenExpenseUpsertPayload): Record<string, unknown> {
  const companyId = requireCompany(data.companyId)
  const canteenId = requireId(data.canteenId, '餐厅ID')
  return {
    companyId,
    canteenId,
    expenseType: (data.expenseType ?? '').trim(),
    expenseDate: (data.expenseDate ?? '').trim(),
    expenseDescription: (data.expenseDescription ?? '').trim(),
    supplierId: trimOrNull(data.supplierId),
    quantity: optionalNumber(data.quantity),
    unitPrice: optionalNumber(data.unitPrice),
    expenseAmount: Number(data.expenseAmount),
    currencyCode: (data.currencyCode ?? '').trim(),
    remark: trimOrNull(data.remark),
    reason: trimOrNull(data.reason),
    changeReason: trimOrNull(data.changeReason)
  }
}

export async function listCanteenExpenses(
  query: CanteenExpenseQuery
): Promise<PageResult<CanteenExpenseVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      canteenId: optionalId(query.canteenId),
      expenseType: query.expenseType || undefined,
      status: query.status || undefined,
      gad10CollectStatus: query.gad10CollectStatus || undefined,
      expenseDateFrom: query.expenseDateFrom?.trim() || undefined,
      expenseDateTo: query.expenseDateTo?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<CanteenExpenseVO>(unwrapResponse(response))
}

export async function getCanteenExpense(id: Id, companyId: Id): Promise<CanteenExpenseVO> {
  const resolvedCompanyId = requireCompany(companyId)
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: resolvedCompanyId }
  })
  return unwrapResponse<CanteenExpenseVO>(response)
}

export async function createCanteenExpense(data: CanteenExpenseUpsertPayload): Promise<string> {
  const body = buildUpsertBody(data)
  const response = await request({
    url: BASE_URL,
    method: 'post',
    headers: idempotentHeaders(),
    data: body
  })
  const result = unwrapResponse<Id | null>(response)
  return result === null || result === undefined ? '' : String(result)
}

export async function updateCanteenExpense(id: Id, data: CanteenExpenseUpsertPayload): Promise<void> {
  const body = buildUpsertBody(data)
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    headers: idempotentHeaders(),
    data: body
  })
}

export async function confirmCanteenExpense(
  id: Id,
  data: CanteenExpenseConfirmPayload
): Promise<void> {
  const companyId = requireCompany(data.companyId)
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    params: { companyId },
    headers: idempotentHeaders(),
    data: {
      companyId,
      reason: trimOrNull(data.reason),
      changeReason: trimOrNull(data.changeReason)
    }
  })
}

export async function cancelCanteenExpense(
  id: Id,
  data: CanteenExpenseCancelPayload
): Promise<void> {
  const companyId = requireCompany(data.companyId)
  const reason = trimOrNull(data.reason)
  if (reason === null) {
    throw new Error('作废原因不能为空')
  }
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId },
    headers: idempotentHeaders(),
    data: {
      companyId,
      reason,
      changeReason: trimOrNull(data.changeReason)
    }
  })
}
