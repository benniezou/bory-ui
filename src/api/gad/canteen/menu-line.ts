import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  MenuLineQuery,
  MenuLineUpsertPayload,
  MenuLineVO
} from '@/types/gad/canteen/menu-line'

/**
 * GAD-07.7 菜单明细 API（`CanteenMenuLineController`，基路径 `/gad/canteen/menu-line`）。
 *
 * - 列表与详情按 companyId 隔离，且列表必须指定 menuId；
 * - 写接口均带 Idempotency-Key 请求头，状态变更的 companyId 为 query 参数；
 * - 仅草稿菜单可新增/修改明细，供餐日期须落在菜单生效范围内。
 */

const BASE_URL = '/gad/canteen/menu-line'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，菜单明细必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-menu-line-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function buildBody(data: MenuLineUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    menuId: queryId(data.menuId) ?? null,
    mealPeriodId: queryId(data.mealPeriodId) ?? null,
    dishId: queryId(data.dishId) ?? null,
    serviceDate: trimOrNull(data.serviceDate),
    plannedQuantity: nullableNumber(data.plannedQuantity),
    salePrice: nullableNumber(data.salePrice),
    currencyCode: trimOrNull(data.currencyCode),
    availableQuantity: nullableNumber(data.availableQuantity),
    lineStatus: trimOrNull(data.lineStatus),
    sortOrder: nullableNumber(data.sortOrder),
    remark: trimOrNull(data.remark),
    changeReason: trimOrNull(data.changeReason)
  }
}

export async function listMenuLines(query: MenuLineQuery): Promise<PageResult<MenuLineVO>> {
  const menuId = queryId(query.menuId)
  if (menuId === undefined) {
    throw new Error('请先选择菜单后再查询菜单明细')
  }
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      menuId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      canteenId: queryId(query.canteenId),
      mealPeriodId: queryId(query.mealPeriodId),
      dishId: queryId(query.dishId),
      serviceDate: query.serviceDate?.trim() || undefined,
      lineStatus: query.lineStatus?.trim() || undefined
    }
  })
  return normalizePage<MenuLineVO>(unwrapResponse<unknown>(response))
}

export async function getMenuLine(id: Id, companyId: Id): Promise<MenuLineVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<MenuLineVO>(response)
}

export async function createMenuLine(data: MenuLineUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildBody(data),
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | number>(response))
}

export async function updateMenuLine(id: Id, data: MenuLineUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildBody(data),
    headers: idempotentHeaders()
  })
}

export async function changeMenuLineStatus(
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
