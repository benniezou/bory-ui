import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ForkliftOperationAbnormalPayload,
  ForkliftOperationCancelPayload,
  ForkliftOperationCompletePayload,
  ForkliftOperationCreatePayload,
  ForkliftOperationQuery,
  ForkliftOperationVO
} from '@/types/gad/vehicle/forklift'

/**
 * GAD-08 叉车运行记录 API（`/gad/vehicle/forklift`）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /、POST /{id}/complete、
 *   POST /{id}/abnormal、POST /{id}/cancel；
 * - 写请求均携带 Idempotency-Key；
 * - 仅 IN_PROGRESS 可执行完成 / 异常 / 取消动作；
 * - 作业日期为 LocalDate（yyyy-MM-dd），开始/结束时间为 LocalDateTime（yyyy-MM-dd HH:mm:ss）。
 */

const BASE_URL = '/gad/vehicle/forklift'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，叉车运行记录必须按公司隔离')
  }
  return value
}

function trimText(value?: string | null): string | null {
  const text = (value ?? '').trim()
  return text === '' ? null : text
}

function toBodyDateTime(value?: string | null): string | null {
  const text = (value ?? '').trim()
  if (text === '') return null
  return text.replace('T', ' ').slice(0, 19)
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-vehicle-forklift-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

export async function listForkliftOperations(
  query: ForkliftOperationQuery
): Promise<PageResult<ForkliftOperationVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      siteId: query.siteId?.trim() || undefined,
      vehicleId: query.vehicleId?.trim() || undefined,
      operatorDriverId: query.operatorDriverId?.trim() || undefined,
      operationStatus: query.operationStatus?.trim() || undefined,
      abnormalFlag: query.abnormalFlag?.trim() || undefined,
      dateFrom: query.dateFrom?.trim() || undefined,
      dateTo: query.dateTo?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<ForkliftOperationVO>(unwrapResponse<unknown>(response))
}

export async function getForkliftOperation(
  id: Id,
  companyId: Id
): Promise<ForkliftOperationVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ForkliftOperationVO>(response)
}

export async function createForkliftOperation(
  data: ForkliftOperationCreatePayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      companyId: requireCompany(data.companyId),
      siteId: data.siteId.trim(),
      vehicleId: data.vehicleId.trim(),
      operatorDriverId: data.operatorDriverId.trim(),
      taskId: trimText(data.taskId),
      operationDate: data.operationDate.trim(),
      startAt: toBodyDateTime(data.startAt),
      startOperatingHours: data.startOperatingHours,
      workLocationId: trimText(data.workLocationId),
      workDescription: trimText(data.workDescription)
    },
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function completeForkliftOperation(
  id: Id,
  data: ForkliftOperationCompletePayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/complete`,
    method: 'post',
    params: { companyId: requireCompany(data.companyId) },
    data: {
      endAt: toBodyDateTime(data.endAt),
      endOperatingHours: data.endOperatingHours,
      workLocationId: trimText(data.workLocationId),
      workDescription: trimText(data.workDescription),
      abnormalFlag: data.abnormalFlag ?? 0,
      abnormalDescription: trimText(data.abnormalDescription)
    },
    headers: idempotentHeaders()
  })
}

export async function abnormalForkliftOperation(
  id: Id,
  data: ForkliftOperationAbnormalPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/abnormal`,
    method: 'post',
    params: { companyId: requireCompany(data.companyId) },
    data: { abnormalDescription: data.abnormalDescription.trim() },
    headers: idempotentHeaders()
  })
}

export async function cancelForkliftOperation(
  id: Id,
  data: ForkliftOperationCancelPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(data.companyId) },
    data: {
      reason: trimText(data.reason),
      comment: trimText(data.comment),
      remark: trimText(data.remark)
    },
    headers: idempotentHeaders()
  })
}
