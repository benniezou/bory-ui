import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  MenuActionPayload,
  MenuQuery,
  MenuUpsertPayload,
  MenuVO
} from '@/types/gad/canteen/menu'

/**
 * GAD-07.6 餐厅菜单 API（`CanteenMenuController`，基路径 `/gad/canteen/menu`）。
 *
 * - 查询与详情按 companyId 隔离；
 * - 写接口与发布/失效/取消动作均带 Idempotency-Key 请求头，动作接口 companyId 为 query；
 * - 仅草稿菜单可修改；发布需至少一条明细；取消原因必填。
 */

const BASE_URL = '/gad/canteen/menu'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，餐厅菜单必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-menu-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function buildBody(data: MenuUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    canteenId: queryId(data.canteenId) ?? null,
    menuCode: trimOrNull(data.menuCode),
    menuName: trimOrNull(data.menuName),
    menuType: trimOrNull(data.menuType),
    effectiveFrom: trimOrNull(data.effectiveFrom),
    effectiveTo: trimOrNull(data.effectiveTo),
    status: trimOrNull(data.status),
    remark: trimOrNull(data.remark),
    changeReason: trimOrNull(data.changeReason)
  }
}

function buildActionBody(payload?: MenuActionPayload): { reason: string } | undefined {
  const reason = trimOrNull(payload?.reason)
  return reason === null ? undefined : { reason }
}

export async function listMenus(query: MenuQuery): Promise<PageResult<MenuVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      canteenId: queryId(query.canteenId),
      menuType: query.menuType?.trim() || undefined,
      status: query.status?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<MenuVO>(unwrapResponse<unknown>(response))
}

export async function getMenu(id: Id, companyId: Id): Promise<MenuVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<MenuVO>(response)
}

export async function createMenu(data: MenuUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildBody(data),
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | number>(response))
}

export async function updateMenu(id: Id, data: MenuUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildBody(data),
    headers: idempotentHeaders()
  })
}

export async function publishMenu(
  id: Id,
  companyId: Id,
  payload?: MenuActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/publish`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: buildActionBody(payload),
    headers: idempotentHeaders()
  })
}

export async function expireMenu(
  id: Id,
  companyId: Id,
  payload?: MenuActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/expire`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: buildActionBody(payload),
    headers: idempotentHeaders()
  })
}

export async function cancelMenu(
  id: Id,
  companyId: Id,
  payload?: MenuActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: buildActionBody(payload),
    headers: idempotentHeaders()
  })
}
