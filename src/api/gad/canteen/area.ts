import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  AreaQuery,
  AreaUpsertPayload,
  AreaVO
} from '@/types/gad/canteen/area'

/**
 * GAD-07.2 餐厅区域 API（`CanteenAreaController`，基路径 `/gad/canteen/area`）。
 *
 * - 查询与详情按 companyId 隔离；
 * - 写接口均带 Idempotency-Key 请求头，状态变更的 companyId 为 query 参数；
 * - 所属餐厅与区域编码创建后不可变，座位容量不得超过餐厅最大就餐容量。
 */

const BASE_URL = '/gad/canteen/area'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，餐厅区域必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-area-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function buildBody(data: AreaUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    canteenId: queryId(data.canteenId) ?? null,
    areaCode: trimOrNull(data.areaCode),
    areaName: trimOrNull(data.areaName),
    areaType: trimOrNull(data.areaType),
    locationId: queryId(data.locationId) ?? null,
    seatingCapacity: nullableNumber(data.seatingCapacity),
    status: trimOrNull(data.status),
    remark: trimOrNull(data.remark),
    changeReason: trimOrNull(data.changeReason)
  }
}

export async function listAreas(query: AreaQuery): Promise<PageResult<AreaVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      canteenId: queryId(query.canteenId),
      areaType: query.areaType?.trim() || undefined,
      status: query.status?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<AreaVO>(unwrapResponse<unknown>(response))
}

export async function getArea(id: Id, companyId: Id): Promise<AreaVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<AreaVO>(response)
}

export async function createArea(data: AreaUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildBody(data),
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | number>(response))
}

export async function updateArea(id: Id, data: AreaUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildBody(data),
    headers: idempotentHeaders()
  })
}

export async function changeAreaStatus(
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
