import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  MeetingExpenseActionPayload,
  MeetingExpenseLinePayload,
  MeetingExpenseLinesPayload,
  MeetingExpenseQuery,
  MeetingExpenseSubmitPayload,
  MeetingExpenseUpsertPayload,
  MeetingExpenseVO
} from '@/types/gad/meeting/expense'

/**
 * GAD-04 会议管理 - 会议费用登记 API（`MeetingExpenseController`，基路径 `/gad/meeting/expense`）。
 *
 * - 列表分页 `GET /list`、详情 `GET /{id}?companyId=`（详情含明细）；
 * - 新增 `POST /`、编辑 `PUT /{id}`（companyId 在请求体，明细随主档整单替换）；
 * - 明细维护 `PUT /{id}/lines`（companyId 在请求体，整单替换）；
 * - 提交 `POST /{id}/submit?companyId=`（无请求体）、确认/驳回/取消 `POST /{id}/confirm|reject|cancel?companyId=`
 *   （请求体 `reason`，驳回/取消必填）；
 * - 所有写接口要求 Idempotency-Key；费用登记编号由后端自动发号，不提交 expenseNo。
 */

const BASE_URL = '/gad/meeting/expense'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，会议费用登记必须指定公司ID')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-meeting-expense-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function trimToNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function optionalId(value?: Id | null): string | undefined {
  if (value === null || value === undefined) return undefined
  const text = String(value).trim()
  return text === '' ? undefined : text
}

function idOrNull(value?: Id | null): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text === '' ? null : text
}

function decimalOrNull(value?: number | null): number | null {
  if (value === null || value === undefined) return null
  if (Number.isNaN(value)) return null
  return value
}

function buildLineBody(line: MeetingExpenseLinePayload): Record<string, unknown> {
  return {
    lineNo: typeof line.lineNo === 'number' && Number.isInteger(line.lineNo) && line.lineNo > 0
      ? line.lineNo
      : null,
    expenseItem: trimToNull(line.expenseItem),
    expenseDescription: trimToNull(line.expenseDescription),
    quantity: decimalOrNull(line.quantity),
    unitCode: trimToNull(line.unitCode),
    unitPrice: decimalOrNull(line.unitPrice),
    amount: decimalOrNull(line.amount),
    taxAmount: decimalOrNull(line.taxAmount),
    currencyCode: trimToNull(line.currencyCode),
    sourceServiceLineId: idOrNull(line.sourceServiceLineId)
  }
}

function buildUpsertBody(payload: MeetingExpenseUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(payload.companyId),
    meetingId: idOrNull(payload.meetingId),
    expenseType: trimToNull(payload.expenseType),
    expenseDate: trimToNull(payload.expenseDate),
    expenseDescription: trimToNull(payload.expenseDescription),
    supplierId: idOrNull(payload.supplierId),
    quantity: decimalOrNull(payload.quantity),
    unitPrice: decimalOrNull(payload.unitPrice),
    amount: decimalOrNull(payload.amount),
    taxAmount: decimalOrNull(payload.taxAmount),
    currencyCode: trimToNull(payload.currencyCode),
    exchangeRate: decimalOrNull(payload.exchangeRate),
    baseCurrencyAmount: decimalOrNull(payload.baseCurrencyAmount),
    costCenterId: idOrNull(payload.costCenterId),
    expenseCategoryId: idOrNull(payload.expenseCategoryId),
    remark: trimToNull(payload.remark),
    lines: (payload.lines ?? []).map((line: MeetingExpenseLinePayload) => buildLineBody(line))
  }
}

export async function listMeetingExpenses(
  query: MeetingExpenseQuery
): Promise<PageResult<MeetingExpenseVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      meetingId: optionalId(query.meetingId),
      expenseType: query.expenseType?.trim() || undefined,
      registrationStatus: query.registrationStatus?.trim() || undefined,
      gad10CollectStatus: query.gad10CollectStatus?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<MeetingExpenseVO>(unwrapResponse<unknown>(response))
}

export async function getMeetingExpense(id: Id, companyId: Id): Promise<MeetingExpenseVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<MeetingExpenseVO>(response)
}

export async function createMeetingExpense(payload: MeetingExpenseUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateMeetingExpense(
  id: Id,
  payload: MeetingExpenseUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function replaceMeetingExpenseLines(
  id: Id,
  payload: MeetingExpenseLinesPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/lines`,
    method: 'put',
    data: {
      companyId: requireCompany(payload.companyId),
      lines: payload.lines.map((line: MeetingExpenseLinePayload) => buildLineBody(line))
    },
    headers: idempotentHeaders()
  })
}

export async function submitMeetingExpense(
  id: Id,
  payload: MeetingExpenseSubmitPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/submit`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    headers: idempotentHeaders()
  })
}

export async function confirmMeetingExpense(
  id: Id,
  payload: MeetingExpenseActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      reason: trimToNull(payload.reason)
    },
    headers: idempotentHeaders()
  })
}

export async function rejectMeetingExpense(
  id: Id,
  payload: MeetingExpenseActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/reject`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      reason: trimToNull(payload.reason)
    },
    headers: idempotentHeaders()
  })
}

export async function cancelMeetingExpense(
  id: Id,
  payload: MeetingExpenseActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      reason: trimToNull(payload.reason)
    },
    headers: idempotentHeaders()
  })
}
