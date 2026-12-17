import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  Id,
  VehicleExpenseCancelPayload,
  VehicleExpenseQuery,
  VehicleExpenseSyncLogQuery,
  VehicleExpenseSyncLogVO,
  VehicleExpenseSyncResultPayload,
  VehicleExpenseUpsertPayload,
  VehicleExpenseVO
} from '@/types/gad/vehicle/expense'

/**
 * GAD-08 车辆费用登记及 GAD-10 费用归集交接 API（`/gad/vehicle/expense`）。
 *
 * - 列表 `GET /list`、详情 `GET /{id}?companyId=`；
 * - 新增 `POST`（DRAFT）、编辑 `PUT /{id}`（仅 DRAFT）；
 * - 确认 `POST /{id}/confirm`（DRAFT→CONFIRMED，生成 PENDING 归集交接记录）；
 * - 取消 `POST /{id}/cancel`（DRAFT 直接取消；CONFIRMED 且归集 PENDING/FAILED 可取消，body 可选 reason ≤500）；
 * - 归集交接记录 `GET /sync-logs`、登记归集结果 `POST /sync-logs/{logId}/result`
 *   （syncStatus 仅 SUCCESS/FAILED，SUCCESS 时 targetRecordId 必填，resultMessage ≤2000）；
 * - 写接口均声明 `Idempotency-Key` 且服务层强制校验，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/vehicle/expense'

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司ID，车辆费用必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-vexp-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function trimOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function idOrNull(value?: Id | null): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text === '' ? null : text
}

function numOrNull(value?: number | null): number | null {
  if (value === null || value === undefined || Number.isNaN(value)) return null
  return value
}

function buildUpsertBody(payload: VehicleExpenseUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(payload.companyId),
    siteId: payload.siteId.trim(),
    vehicleId: payload.vehicleId.trim(),
    tripId: idOrNull(payload.tripId),
    expenseType: payload.expenseType,
    expenseDate: payload.expenseDate.trim(),
    expenseDescription: payload.expenseDescription.trim(),
    supplierId: idOrNull(payload.supplierId),
    sourceType: trimOrNull(payload.sourceType),
    sourceId: idOrNull(payload.sourceId),
    amount: payload.amount,
    taxAmount: numOrNull(payload.taxAmount),
    currencyCode: payload.currencyCode.trim(),
    costDepartmentId: idOrNull(payload.costDepartmentId),
    remark: trimOrNull(payload.remark)
  }
}

export async function listExpenses(
  query: VehicleExpenseQuery
): Promise<PageResult<VehicleExpenseVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      siteId: query.siteId?.trim() || undefined,
      vehicleId: query.vehicleId?.trim() || undefined,
      expenseType: query.expenseType || undefined,
      status: query.status || undefined,
      gad10CollectStatus: query.gad10CollectStatus || undefined,
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<VehicleExpenseVO>(unwrapResponse<unknown>(response))
}

export async function getExpense(id: Id, companyId: Id): Promise<VehicleExpenseVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VehicleExpenseVO>(response)
}

export async function createExpense(payload: VehicleExpenseUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateExpense(id: Id, payload: VehicleExpenseUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function confirmExpense(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function cancelExpense(id: Id, payload: VehicleExpenseCancelPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: { reason: trimOrNull(payload.reason) },
    headers: idempotentHeaders()
  })
}

export async function listExpenseSyncLogs(
  query: VehicleExpenseSyncLogQuery
): Promise<PageResult<VehicleExpenseSyncLogVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/sync-logs`,
    method: 'get',
    params: {
      companyId,
      sourceId: query.sourceId?.trim() || undefined,
      syncStatus: query.syncStatus || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<VehicleExpenseSyncLogVO>(unwrapResponse<unknown>(response))
}

export async function markExpenseSyncResult(
  logId: Id,
  payload: VehicleExpenseSyncResultPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/sync-logs/${idPath(logId)}/result`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      targetRecordId: idOrNull(payload.targetRecordId),
      syncStatus: payload.syncStatus,
      resultMessage: trimOrNull(payload.resultMessage)
    },
    headers: idempotentHeaders()
  })
}
