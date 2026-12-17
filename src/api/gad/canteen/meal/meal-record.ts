import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  CanteenMealRecordCreatePayload,
  CanteenMealRecordQuery,
  CanteenMealRecordUpdatePayload,
  CanteenMealRecordVO,
  CanteenMealRecordVoidPayload
} from '@/types/gad/canteen/meal/meal-record'
import type { PageResult } from '@/types/gad/common/api'

/**
 * GAD-07 员工就餐记录 API（后端 `CanteenMealRecordController`，基路径 `/gad/canteen/meal-record`）。
 * 新建不允许手工指定 mealRecordNo，补贴金额与应付金额由系统按补贴标准计算；
 * 编辑仅允许维护非消费信息（就餐方式/支付方式/员工姓名/部门/备注）；作废必填原因。
 */

const BASE_URL = '/gad/canteen/meal-record'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，就餐记录必须按公司隔离操作')
  }
  return value
}

function trimOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function toIsoDateTime(value?: string | null): string | undefined {
  const text = value === null || value === undefined ? '' : value.trim()
  if (text === '') return undefined
  return text.replace(' ', 'T')
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-cmr-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listCanteenMealRecords(
  query: CanteenMealRecordQuery
): Promise<PageResult<CanteenMealRecordVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      canteenId: query.canteenId?.trim() || undefined,
      mealPeriodId: query.mealPeriodId?.trim() || undefined,
      employeeId: query.employeeId?.trim() || undefined,
      dinerType: query.dinerType || undefined,
      recordSource: query.recordSource || undefined,
      recordStatus: query.recordStatus || undefined,
      externalRecordNo: query.externalRecordNo?.trim() || undefined,
      mealAtFrom: toIsoDateTime(query.mealAtFrom),
      mealAtTo: toIsoDateTime(query.mealAtTo),
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<CanteenMealRecordVO>(unwrapResponse<unknown>(response))
}

export async function getCanteenMealRecord(id: Id, companyId: Id): Promise<CanteenMealRecordVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<CanteenMealRecordVO>(response)
}

// ---------------------------------------------------------------- 写入

export async function createCanteenMealRecord(data: CanteenMealRecordCreatePayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      companyId: requireCompany(data.companyId),
      canteenId: data.canteenId.trim(),
      servicePlanId: trimOrNull(data.servicePlanId),
      mealPeriodId: data.mealPeriodId.trim(),
      employeeId: trimOrNull(data.employeeId),
      employeeName: trimOrNull(data.employeeName),
      departmentId: trimOrNull(data.departmentId),
      dinerType: data.dinerType ?? undefined,
      mealMethod: data.mealMethod ?? undefined,
      mealAt: data.mealAt,
      quantity: data.quantity,
      grossAmount: data.grossAmount,
      currencyCode: data.currencyCode.trim(),
      paymentMethod: data.paymentMethod ?? null,
      externalRecordNo: trimOrNull(data.externalRecordNo),
      recordSource: data.recordSource ?? undefined,
      remark: trimOrNull(data.remark),
      changeReason: trimOrNull(data.changeReason)
    },
    headers: idempotentHeaders()
  })
  const id = unwrapResponse<Id | number | null>(response)
  return id === null || id === undefined ? '' : String(id)
}

export async function updateCanteenMealRecord(
  id: Id,
  data: CanteenMealRecordUpdatePayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: {
      companyId: requireCompany(data.companyId),
      mealMethod: data.mealMethod ?? null,
      paymentMethod: data.paymentMethod ?? null,
      employeeName: trimOrNull(data.employeeName),
      departmentId: trimOrNull(data.departmentId),
      remark: data.remark === undefined || data.remark === null ? null : data.remark.trim(),
      changeReason: trimOrNull(data.changeReason)
    },
    headers: idempotentHeaders()
  })
}

export async function voidCanteenMealRecord(
  id: Id,
  data: CanteenMealRecordVoidPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/void`,
    method: 'post',
    params: { companyId: requireCompany(data.companyId) },
    data: {
      reason: data.reason.trim(),
      changeReason: trimOrNull(data.changeReason)
    },
    headers: idempotentHeaders()
  })
}
