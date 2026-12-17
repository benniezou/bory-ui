import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  ExpenseAdjustmentActionPayload,
  ExpenseAdjustmentQuery,
  ExpenseAdjustmentUpsertPayload,
  ExpenseAdjustmentVO
} from '@/types/gad/expense/adjustment'
import type { PageResult } from '@/types/gad/common/api'

/**
 * GAD-10 费用调整 API（`ExpenseAdjustmentController`，基路径 `/gad/expense/adjustment`）。
 *
 * - 调整单号由系统发号（GAD-EAD），请求体不携带 adjustmentNo；
 * - 原始费用单不可变更；币种需与原费用单一致；CORRECTION 金额>=0，其余>0（后端校验）；
 * - 状态机：DRAFT→CONFIRMED/CANCELLED；CONFIRMED→POSTED/CANCELLED；仅 DRAFT 可编辑；
 * - 所有写接口均携带生成的 Idempotency-Key（动作接口兼容 query + body 合并）。
 */

const BASE_URL = '/gad/expense/adjustment'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，无法访问费用调整接口')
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

function dateParam(value?: string | null): string | undefined {
  if (value === null || value === undefined) return undefined
  const text = value.trim().slice(0, 10)
  return text === '' ? undefined : text
}

function dateOrNull(value?: string | null): string | null {
  const text = dateParam(value)
  return text === undefined ? null : text
}

function newIdempotencyKey(): string {
  const cryptoObj = globalThis.crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-eadj-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

export async function listExpenseAdjustments(
  query: ExpenseAdjustmentQuery
): Promise<PageResult<ExpenseAdjustmentVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword?.trim() || undefined,
      originalExpenseId: optionalId(query.originalExpenseId),
      adjustmentType: query.adjustmentType?.trim() || undefined,
      adjustmentStatus: query.adjustmentStatus?.trim() || undefined
    }
  })
  return normalizePage<ExpenseAdjustmentVO>(unwrapResponse<unknown>(response))
}

export async function getExpenseAdjustment(id: Id, companyId: Id): Promise<ExpenseAdjustmentVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ExpenseAdjustmentVO>(response)
}

function buildUpsertBody(data: ExpenseAdjustmentUpsertPayload): Record<string, unknown> {
  const companyId = requireCompany(data.companyId)
  return {
    companyId,
    originalExpenseId: requireId(data.originalExpenseId, '原始费用单ID'),
    adjustmentType: (data.adjustmentType ?? '').trim().toUpperCase(),
    adjustmentReason: data.adjustmentReason.trim(),
    adjustmentAmount: optionalNumber(data.adjustmentAmount),
    currencyCode: (data.currencyCode ?? '').trim().toUpperCase(),
    adjustmentDate: dateOrNull(data.adjustmentDate),
    reason: textOrNull(data.reason)
  }
}

export async function createExpenseAdjustment(
  data: ExpenseAdjustmentUpsertPayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    headers: idempotentHeaders(),
    data: buildUpsertBody(data)
  })
  return unwrapResponse<string>(response)
}

export async function updateExpenseAdjustment(
  id: Id,
  data: ExpenseAdjustmentUpsertPayload
): Promise<void> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    headers: idempotentHeaders(),
    data: buildUpsertBody(data)
  })
  unwrapResponse<unknown>(response)
}

async function executeAdjustmentAction(
  action: 'confirm' | 'post' | 'cancel',
  payload: ExpenseAdjustmentActionPayload
): Promise<void> {
  const companyId = requireCompany(payload.companyId)
  const reason = textOrNull(payload.reason)
  const response = await request({
    url: `${BASE_URL}/${idPath(payload.id)}/${action}`,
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
  unwrapResponse<unknown>(response)
}

export async function confirmExpenseAdjustment(
  payload: ExpenseAdjustmentActionPayload
): Promise<void> {
  return executeAdjustmentAction('confirm', payload)
}

export async function postExpenseAdjustment(
  payload: ExpenseAdjustmentActionPayload
): Promise<void> {
  return executeAdjustmentAction('post', payload)
}

export async function cancelExpenseAdjustment(
  payload: ExpenseAdjustmentActionPayload
): Promise<void> {
  return executeAdjustmentAction('cancel', payload)
}
