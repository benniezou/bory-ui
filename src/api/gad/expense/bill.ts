import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  ExpenseBillActionPayload,
  ExpenseBillActionType,
  ExpenseBillQuery,
  ExpenseBillSourceCheckVO,
  ExpenseBillSourceQuery,
  ExpenseBillUpsertPayload,
  ExpenseBillVO
} from '@/types/gad/expense/bill'
import type { PageResult } from '@/types/gad/common/api'

/**
 * GAD-10 费用单 API（`ExpenseBillController`，基路径 `/gad/expense/bill`）。
 *
 * - 费用单号由系统发号（GAD-EXP），请求体不携带 expenseNo；
 * - 来源校验 /source-check 为 GET（权限 gad:expense:bill:query），后端要求 (sourceDomain 且 sourceBusinessType) 或 sourceEventId；
 * - 来源归集新增 /from-source 要求 sourceBusinessId 非空；两者共用同一套字段规范化与来源唯一性校验；
 * - 状态机：DRAFT→SUBMITTED/CANCELLED；SUBMITTED→CONFIRMED/REJECTED/DRAFT(退回)/CANCELLED；
 *   REJECTED→CANCELLED；CONFIRMED→POSTED；POSTED→CLOSED；仅 DRAFT 可编辑/维护明细；
 * - 驳回与退回必须填写审核意见；过账可选传财务状态与财务单据号；
 * - 所有写接口均携带生成的 Idempotency-Key（动作接口兼容 query + body 合并）。
 */

const BASE_URL = '/gad/expense/bill'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，无法访问费用单接口')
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
  return `gad-exp-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listExpenseBills(
  query: ExpenseBillQuery
): Promise<PageResult<ExpenseBillVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword?.trim() || undefined,
      expenseType: query.expenseType?.trim() || undefined,
      expenseStatus: query.expenseStatus?.trim() || undefined,
      financeStatus: query.financeStatus?.trim() || undefined,
      expenseCategoryId: optionalId(query.expenseCategoryId),
      sourceDomain: query.sourceDomain?.trim() || undefined,
      sourceBusinessType: query.sourceBusinessType?.trim() || undefined,
      sourceBusinessId: optionalId(query.sourceBusinessId),
      sourceEventId: query.sourceEventId?.trim() || undefined,
      departmentId: optionalId(query.departmentId),
      expenseDateFrom: dateParam(query.expenseDateFrom),
      expenseDateTo: dateParam(query.expenseDateTo)
    }
  })
  return normalizePage<ExpenseBillVO>(unwrapResponse<unknown>(response))
}

export async function getExpenseBill(id: Id, companyId: Id): Promise<ExpenseBillVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ExpenseBillVO>(response)
}

export async function checkExpenseBillSource(
  query: ExpenseBillSourceQuery
): Promise<ExpenseBillSourceCheckVO> {
  const companyId = requireCompany(query.companyId)
  const sourceDomain = textOrNull(query.sourceDomain)
  const sourceBusinessType = textOrNull(query.sourceBusinessType)
  const sourceBusinessId = optionalId(query.sourceBusinessId)
  const sourceLineId = optionalId(query.sourceLineId)
  const sourceEventId = textOrNull(query.sourceEventId)
  const hasBusinessSource = sourceDomain !== null && sourceBusinessType !== null
  if (!hasBusinessSource && sourceEventId === null) {
    throw new Error('来源校验需提供来源域与来源业务类型，或来源事件ID')
  }
  const response = await request({
    url: `${BASE_URL}/source-check`,
    method: 'get',
    params: {
      companyId,
      sourceDomain: sourceDomain ?? undefined,
      sourceBusinessType: sourceBusinessType ?? undefined,
      sourceBusinessId: sourceBusinessId ?? undefined,
      sourceLineId: sourceLineId ?? undefined,
      sourceEventId: sourceEventId ?? undefined
    }
  })
  return unwrapResponse<ExpenseBillSourceCheckVO>(response)
}

// ---------------------------------------------------------------- 写入

function buildUpsertBody(data: ExpenseBillUpsertPayload): Record<string, unknown> {
  const companyId = requireCompany(data.companyId)
  const baseCurrencyCode = textOrNull(data.baseCurrencyCode)
  return {
    companyId,
    siteId: nullableId(data.siteId),
    expenseTitle: (data.expenseTitle ?? '').trim(),
    expenseType: (data.expenseType ?? '').trim().toUpperCase(),
    sourceDomain: (data.sourceDomain ?? '').trim(),
    sourceBusinessType: (data.sourceBusinessType ?? '').trim().toUpperCase(),
    sourceBusinessId: nullableId(data.sourceBusinessId),
    sourceBusinessNo: textOrNull(data.sourceBusinessNo),
    sourceLineId: nullableId(data.sourceLineId),
    sourceEventId: textOrNull(data.sourceEventId),
    expenseCategoryId: requireId(data.expenseCategoryId, '费用分类ID'),
    expenseDate: dateOrNull(data.expenseDate),
    accountingDate: dateOrNull(data.accountingDate),
    departmentId: nullableId(data.departmentId),
    departmentName: textOrNull(data.departmentName),
    responsibleEmployeeId: nullableId(data.responsibleEmployeeId),
    responsibleName: textOrNull(data.responsibleName),
    supplierId: nullableId(data.supplierId),
    supplierName: textOrNull(data.supplierName),
    invoiceNo: textOrNull(data.invoiceNo),
    invoiceDate: dateOrNull(data.invoiceDate),
    invoiceType: textOrNull(data.invoiceType),
    currencyCode: (data.currencyCode ?? '').trim().toUpperCase(),
    exchangeRate: optionalNumber(data.exchangeRate),
    netAmount: optionalNumber(data.netAmount),
    taxAmount: optionalNumber(data.taxAmount),
    grossAmount: optionalNumber(data.grossAmount),
    baseCurrencyCode: baseCurrencyCode === null ? null : baseCurrencyCode.toUpperCase(),
    baseNetAmount: optionalNumber(data.baseNetAmount),
    baseTaxAmount: optionalNumber(data.baseTaxAmount),
    baseGrossAmount: optionalNumber(data.baseGrossAmount),
    expenseDescription: textOrNull(data.expenseDescription),
    reason: textOrNull(data.reason)
  }
}

export async function createExpenseBill(data: ExpenseBillUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    headers: idempotentHeaders(),
    data: buildUpsertBody(data)
  })
  return unwrapResponse<string>(response)
}

export async function createExpenseBillFromSource(data: ExpenseBillUpsertPayload): Promise<string> {
  const body = buildUpsertBody(data)
  if (body.sourceBusinessId === null) {
    throw new Error('来源归集新增必须提供来源业务ID')
  }
  const response = await request({
    url: `${BASE_URL}/from-source`,
    method: 'post',
    headers: idempotentHeaders(),
    data: body
  })
  return unwrapResponse<string>(response)
}

export async function updateExpenseBill(id: Id, data: ExpenseBillUpsertPayload): Promise<void> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    headers: idempotentHeaders(),
    data: buildUpsertBody(data)
  })
  unwrapResponse<unknown>(response)
}

const BILL_ACTION_PATHS: Record<ExpenseBillActionType, string> = {
  submit: 'submit',
  approve: 'approve',
  reject: 'reject',
  return: 'return',
  cancel: 'cancel',
  post: 'post',
  close: 'close'
}

function buildActionBody(
  action: ExpenseBillActionType,
  payload: ExpenseBillActionPayload
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    companyId: requireCompany(payload.companyId),
    reason: textOrNull(payload.reason)
  }
  if (action === 'approve' || action === 'reject' || action === 'return') {
    body.reviewComment = textOrNull(payload.reviewComment)
  }
  if (action === 'post') {
    const financeStatus = textOrNull(payload.financeStatus)
    body.financeStatus = financeStatus === null ? null : financeStatus.toUpperCase()
    body.financeDocumentNo = textOrNull(payload.financeDocumentNo)
  }
  return body
}

async function executeBillAction(
  action: ExpenseBillActionType,
  payload: ExpenseBillActionPayload
): Promise<void> {
  const body = buildActionBody(action, payload)
  const reason = body.reason as string | null
  const params: Record<string, unknown> = {
    companyId: body.companyId,
    reason: reason ?? undefined
  }
  if (action === 'post') {
    const financeStatus = body.financeStatus as string | null
    const financeDocumentNo = body.financeDocumentNo as string | null
    params.financeStatus = financeStatus ?? undefined
    params.financeDocumentNo = financeDocumentNo ?? undefined
  }
  if (action === 'approve' || action === 'reject' || action === 'return') {
    const reviewComment = body.reviewComment as string | null
    params.reviewComment = reviewComment ?? undefined
  }
  const response = await request({
    url: `${BASE_URL}/${idPath(payload.id)}/${BILL_ACTION_PATHS[action]}`,
    method: 'post',
    headers: idempotentHeaders(),
    params,
    data: body
  })
  unwrapResponse<unknown>(response)
}

export async function submitExpenseBill(payload: ExpenseBillActionPayload): Promise<void> {
  return executeBillAction('submit', payload)
}

export async function approveExpenseBill(payload: ExpenseBillActionPayload): Promise<void> {
  return executeBillAction('approve', payload)
}

export async function rejectExpenseBill(payload: ExpenseBillActionPayload): Promise<void> {
  return executeBillAction('reject', payload)
}

export async function returnExpenseBill(payload: ExpenseBillActionPayload): Promise<void> {
  return executeBillAction('return', payload)
}

export async function cancelExpenseBill(payload: ExpenseBillActionPayload): Promise<void> {
  return executeBillAction('cancel', payload)
}

export async function postExpenseBill(payload: ExpenseBillActionPayload): Promise<void> {
  return executeBillAction('post', payload)
}

export async function closeExpenseBill(payload: ExpenseBillActionPayload): Promise<void> {
  return executeBillAction('close', payload)
}
