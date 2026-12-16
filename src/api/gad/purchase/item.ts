import request from '@/utils/request'

import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type {
  Id,
  ItemActionCode,
  ItemPage,
  ItemQueryParams,
  ItemQuickAddPayload,
  ItemUpdatePayload,
  ItemUpsertPayload,
  SupplyItem
} from '@/types/gad/purchase/item'

/**
 * GAD-02.1.1 行政物品档案 API（后端 `SupplyItemController`，基路径 `/gad/supply/item`）。
 *
 * 契约要点：
 * - 状态动作各走各的端点（submit/confirm/reject/suspend/resume/close），
 *   没有通用 updateStatus；companyId/version/reason 一律 query 参数（`@RequestParam`）；
 * - 写接口带 `Idempotency-Key` 请求头（服务端 `IdempotencyGuard.requireKey` 必校验），
 *   每次用户提交动作生成一个新键，重放由服务端幂等表兜底；
 * - `GET /{id}/actions` 返回纯字符串数组，是按钮显隐的唯一依据（前端不推断状态机）；
 * - 409 版本冲突：`request.ts` 拦截器对非 200 业务码会弹全局提示并 reject 原始串，
 *   message 可能丢失，所以调用方 catch 后统一刷新列表兜底（页面按刷新重试口径处理）。
 */

const BASE_URL = '/gad/supply/item'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，行政物品档案必须按公司隔离查询')
  }
  return value
}

/** Idempotency-Key：浏览器原生 UUID v4，无则退化时间戳+随机串 */
function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-it-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listItems(query: ItemQueryParams): Promise<ItemPage> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...query, companyId }
  })
  return normalizePage<SupplyItem>(unwrapResponse<unknown>(response))
}

export async function getItem(id: Id, companyId: Id): Promise<SupplyItem> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<SupplyItem>(response)
}

/** 请购选物品下拉（§7 闸门）：默认只出 ACTIVE，includePending 追加待确认 */
export async function listItemOptions(params: {
  companyId: Id
  categoryId?: Id
  keyword?: string
  includePending?: boolean
  limit?: number
}): Promise<SupplyItem[]> {
  const response = await request({
    url: `${BASE_URL}/options`,
    method: 'get',
    params: {
      companyId: requireCompany(params.companyId),
      categoryId: params.categoryId,
      keyword: params.keyword,
      includePending: params.includePending ?? false,
      limit: params.limit ?? 50
    }
  })
  return normalizeRows<SupplyItem>(unwrapResponse<unknown>(response))
}

/** 服务端计算的可执行动作（按钮显隐唯一来源） */
export async function getItemActions(id: Id, companyId: Id): Promise<ItemActionCode[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/actions`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  const rows = normalizeRows<unknown>(unwrapResponse<unknown>(response))
  return rows.filter((item): item is ItemActionCode => typeof item === 'string')
}

// ---------------------------------------------------------------- 建档

export async function createItem(data: ItemUpsertPayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

/** 采购页快速新增（入口 B）：判重命中返回已有物品 ID，供调用方回填选中 */
export async function quickAddItem(data: ItemQuickAddPayload): Promise<Id> {
  const response = await request({
    url: `${BASE_URL}/quick-add`,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

export async function updateItem(id: Id, data: ItemUpdatePayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}

// ---------------------------------------------------------------- 状态动作

/** 状态动作公共参数：companyId/version 必传（@RequestParam） */
export interface ItemActionParams {
  companyId: Id
  version: number
  reason?: string
  remark?: string
}

async function postAction(
  id: Id,
  action: string,
  params: ItemActionParams
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/${action}`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      ...(params.reason !== undefined && params.reason !== ''
        ? { reason: params.reason }
        : {}),
      ...(params.remark !== undefined && params.remark !== ''
        ? { remark: params.remark }
        : {})
    },
    headers: idempotentHeaders()
  })
}

export function submitItem(id: Id, params: ItemActionParams): Promise<void> {
  return postAction(id, 'submit', params)
}

/** 确认（F6：确认人不得是新增人，服务端校验） */
export function confirmItem(id: Id, params: ItemActionParams): Promise<void> {
  return postAction(id, 'confirm', params)
}

export function rejectItem(id: Id, params: ItemActionParams): Promise<void> {
  return postAction(id, 'reject', params)
}

export function suspendItem(id: Id, params: ItemActionParams): Promise<void> {
  return postAction(id, 'suspend', params)
}

export function resumeItem(id: Id, params: ItemActionParams): Promise<void> {
  return postAction(id, 'resume', params)
}

export function closeItem(id: Id, params: ItemActionParams): Promise<void> {
  return postAction(id, 'close', params)
}

/** 删除仅对草稿开放（F3：编码作废保留，不回流流水池） */
export async function removeItem(
  id: Id,
  params: { companyId: Id; version: number }
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'delete',
    params: { companyId: requireCompany(params.companyId), version: params.version },
    headers: idempotentHeaders()
  })
}

// ---------------------------------------------------------------- 错误判定

/**
 * 版本冲突判定：HTTP/业务码 409，或后端「已被他人修改/并发创建冲突」文案。
 * request 拦截器对业务 code!=200 会丢失 msg，因此页面把「出错即刷新」作为兜底，
 * 本函数只用于把提示文案收敛成「刷新后重试」。
 */
export function isItemVersionConflict(error: unknown): boolean {
  const normalized = normalizeError(error)
  if (normalized.httpStatus === 409 || normalized.code === '409') {
    return true
  }
  return normalized.message.includes('已被他人修改') || normalized.message.includes('并发创建冲突')
}

/** 判重冲突（IT-E01）：后端文案「已存在相同物品：GAD-ITxxxxx 名称」 */
export function isItemDuplicateError(error: unknown): boolean {
  return normalizeError(error).message.includes('已存在相同物品')
}
