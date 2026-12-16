import request from '@/utils/request'

import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  DirectPurchaseLimit,
  Id,
  LimitPage,
  LimitQueryParams,
  LimitUpdatePayload,
  LimitUpsertPayload
} from '@/types/gad/purchase/direct-limit'

/**
 * GAD-02.1.5 §4 零星采购限额 API（后端 `SupplyDirectLimitController`，基路径 `/gad/supply/direct-limit`）。
 *
 * 契约要点：
 * - 限额是执行时三重校验（角色/分类/单笔金额）与拆单三式的数据源；
 * - 启用/停用/调整均为 CAS 动作：companyId/version（disable 另带 reason）走 query；
 * - 写接口带 `Idempotency-Key` 请求头；
 * - 同角色 + 同分类的重复配置由服务端判重拒绝（含「已存在」文案）。
 */

const BASE_URL = '/gad/supply/direct-limit'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，零星采购限额必须按公司隔离维护')
  }
  return value
}

/** Idempotency-Key：浏览器原生 UUID v4，无则退化时间戳+随机串 */
function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-dl-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listLimits(query: LimitQueryParams): Promise<LimitPage> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...query, companyId }
  })
  return normalizePage<DirectPurchaseLimit>(unwrapResponse<unknown>(response))
}

export async function getLimit(id: Id, companyId: Id): Promise<DirectPurchaseLimit> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<DirectPurchaseLimit>(response)
}

// ---------------------------------------------------------------- 维护

export async function createLimit(data: LimitUpsertPayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

/** 金额/生效区间调整（乐观锁） */
export async function updateLimit(id: Id, data: LimitUpdatePayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}

export async function enableLimit(
  id: Id,
  params: { companyId: Id; version: number }
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/enable`,
    method: 'post',
    params: { companyId: requireCompany(params.companyId), version: params.version },
    headers: idempotentHeaders()
  })
}

export async function disableLimit(
  id: Id,
  params: { companyId: Id; version: number; reason: string }
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/disable`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      reason: params.reason
    },
    headers: idempotentHeaders()
  })
}

/** 删除（启用中的限额不可删，服务端拒绝） */
export async function removeLimit(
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

/** 版本冲突判定：409 或「已被他人修改」文案，页面按刷新重试口径处理 */
export function isLimitVersionConflict(error: unknown): boolean {
  const normalized = normalizeError(error)
  if (normalized.httpStatus === 409 || normalized.code === '409') {
    return true
  }
  return normalized.message.includes('已被他人修改')
}
