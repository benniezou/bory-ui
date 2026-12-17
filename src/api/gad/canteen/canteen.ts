import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  CanteenQuery,
  CanteenUpsertPayload,
  CanteenVO
} from '@/types/gad/canteen/canteen'

/**
 * GAD-07.1 员工餐厅档案 API（`CanteenController`，基路径 `/gad/canteen/canteen`）。
 *
 * - 查询与详情按 companyId 隔离；
 * - 写接口均带 Idempotency-Key 请求头，状态变更的 companyId 为 query 参数；
 * - 编码创建后不可变，非草稿餐厅不可变更地点/服务方式，CLOSED 不可修改。
 */

const BASE_URL = '/gad/canteen/canteen'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，员工餐厅必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-canteen-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function toId(value: Id | number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value)
}

function trimOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const trimmed = String(value).trim()
  return trimmed === '' ? null : trimmed
}

function queryId(value?: Id | null): string | undefined {
  const trimmed = value === null || value === undefined ? '' : String(value).trim()
  return trimmed === '' ? undefined : trimmed
}

function nullableNumber(value?: number | null): number | null {
  return value === null || value === undefined || Number.isNaN(value) ? null : value
}

function buildBody(data: CanteenUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    canteenCode: trimOrNull(data.canteenCode),
    canteenName: trimOrNull(data.canteenName),
    locationId: queryId(data.locationId) ?? null,
    addressSnapshot: trimOrNull(data.addressSnapshot),
    contactPerson: trimOrNull(data.contactPerson),
    contactMobile: trimOrNull(data.contactMobile),
    capacity: nullableNumber(data.capacity),
    serviceMode: trimOrNull(data.serviceMode),
    openingDate: trimOrNull(data.openingDate),
    closingDate: trimOrNull(data.closingDate),
    status: trimOrNull(data.status),
    remark: trimOrNull(data.remark),
    changeReason: trimOrNull(data.changeReason)
  }
}

export async function listCanteens(query: CanteenQuery): Promise<PageResult<CanteenVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      status: query.status?.trim() || undefined,
      serviceMode: query.serviceMode?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<CanteenVO>(unwrapResponse<unknown>(response))
}

export async function getCanteen(id: Id, companyId: Id): Promise<CanteenVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<CanteenVO>(response)
}

export async function createCanteen(data: CanteenUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildBody(data),
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | number>(response))
}

export async function updateCanteen(id: Id, data: CanteenUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildBody(data),
    headers: idempotentHeaders()
  })
}

export async function changeCanteenStatus(
  id: Id,
  companyId: Id,
  targetStatus: string,
  reason?: string
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/status`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { targetStatus, reason: trimOrNull(reason) ?? undefined },
    headers: idempotentHeaders()
  })
}
