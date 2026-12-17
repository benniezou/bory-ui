/**
 * GAD-07 员工餐厅：费用归集交接接口（/gad/canteen/expense-sync）。
 */
import request from '@/utils/request'

import type { PageResult } from '@/types/gad/common/api'
import type {
  CanteenExpenseSyncCheckVO,
  CanteenExpenseSyncCollectPayload,
  CanteenExpenseSyncFailPayload,
  CanteenExpenseSyncLogQuery,
  CanteenExpenseSyncLogVO,
  CanteenExpenseSyncReversePayload,
  CanteenExpenseSyncSuccessPayload
} from '@/types/gad/canteen/finance/expense-sync'
import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'

const BASE_URL = '/gad/canteen/expense-sync'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId: Id | null | undefined): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，无法访问费用归集交接接口')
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

function newIdempotencyKey(): string {
  const cryptoObj = globalThis.crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-expense-sync-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

export async function listCanteenExpenseSyncLogs(
  query: CanteenExpenseSyncLogQuery
): Promise<PageResult<CanteenExpenseSyncLogVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      sourceType: query.sourceType || undefined,
      sourceId: optionalId(query.sourceId),
      syncStatus: query.syncStatus || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<CanteenExpenseSyncLogVO>(unwrapResponse(response))
}

export async function getCanteenExpenseSyncLog(
  id: Id,
  companyId: Id
): Promise<CanteenExpenseSyncLogVO> {
  const resolvedCompanyId = requireCompany(companyId)
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: resolvedCompanyId }
  })
  return unwrapResponse<CanteenExpenseSyncLogVO>(response)
}

export async function checkCanteenExpenseSync(
  companyId: Id,
  expenseId: Id
): Promise<CanteenExpenseSyncCheckVO> {
  const resolvedCompanyId = requireCompany(companyId)
  const resolvedExpenseId = requireId(expenseId, '费用ID')
  const response = await request({
    url: `${BASE_URL}/check`,
    method: 'get',
    params: { companyId: resolvedCompanyId, expenseId: resolvedExpenseId }
  })
  return unwrapResponse<CanteenExpenseSyncCheckVO>(response)
}

export async function collectCanteenExpenseSync(
  data: CanteenExpenseSyncCollectPayload
): Promise<string> {
  const companyId = requireCompany(data.companyId)
  const expenseId = requireId(data.expenseId, '费用ID')
  const response = await request({
    url: `${BASE_URL}/collect`,
    method: 'post',
    headers: idempotentHeaders(),
    data: { companyId, expenseId }
  })
  const result = unwrapResponse<Id | null>(response)
  return result === null || result === undefined ? '' : String(result)
}

export async function markCanteenExpenseSyncSuccess(
  id: Id,
  data: CanteenExpenseSyncSuccessPayload
): Promise<void> {
  const companyId = requireCompany(data.companyId)
  const targetRecordId = requireId(data.targetRecordId, '目标费用记录ID')
  await request({
    url: `${BASE_URL}/${idPath(id)}/mark-success`,
    method: 'post',
    params: { companyId },
    headers: idempotentHeaders(),
    data: {
      targetRecordId,
      resultMessage: trimOrNull(data.resultMessage)
    }
  })
}

export async function markCanteenExpenseSyncFailed(
  id: Id,
  data: CanteenExpenseSyncFailPayload
): Promise<void> {
  const companyId = requireCompany(data.companyId)
  const resultMessage = trimOrNull(data.resultMessage)
  if (resultMessage === null) {
    throw new Error('失败原因不能为空')
  }
  await request({
    url: `${BASE_URL}/${idPath(id)}/mark-failed`,
    method: 'post',
    params: { companyId },
    headers: idempotentHeaders(),
    data: { resultMessage }
  })
}

export async function reverseCanteenExpenseSync(
  id: Id,
  data: CanteenExpenseSyncReversePayload
): Promise<void> {
  const companyId = requireCompany(data.companyId)
  const reason = trimOrNull(data.reason)
  if (reason === null) {
    throw new Error('冲销原因不能为空')
  }
  await request({
    url: `${BASE_URL}/${idPath(id)}/reverse`,
    method: 'post',
    params: { companyId },
    headers: idempotentHeaders(),
    data: { reason }
  })
}
