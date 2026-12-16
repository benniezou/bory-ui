import request from '@/utils/request'

import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type {
  ArrivalActionCode,
  ArrivalPage,
  ArrivalQueryParams,
  ArrivalUpdatePayload,
  ArrivalUpsertPayload,
  Id,
  SupplyArrival
} from '@/types/gad/purchase/arrival'

/**
 * GAD-02.1.6 到货登记 API（后端 `SupplyArrivalController`，基路径 `/gad/supply/arrival`）。
 *
 * 契约要点：
 * - 到货只写实到量与凭证，不动库存；库存变化由验收 + 入库切片负责（GAD-02.1.7）；
 * - `POST /{id}/cancel` 用 query 参数（`@RequestParam`）：companyId/version/reason 必传；
 * - 写接口带 `Idempotency-Key` 请求头，每次动作生成新键，重放由服务端幂等表兜底；
 * - 列表 VO 已按行下发 `availableActions`（服务端一条 SQL 探测验收引用），
 *   `GET /{id}/actions` 仅用于行内动作前后的即时刷新；
 * - 409 版本冲突：拦截器可能吞掉 msg，调用方 catch 后统一刷新列表兜底。
 */

const BASE_URL = '/gad/supply/arrival'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，到货登记必须按公司隔离查询')
  }
  return value
}

/** Idempotency-Key：浏览器原生 UUID v4，无则退化时间戳+随机串 */
function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-ar-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listArrivals(query: ArrivalQueryParams): Promise<ArrivalPage> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...query, companyId }
  })
  return normalizePage<SupplyArrival>(unwrapResponse<unknown>(response))
}

export async function getArrival(id: Id, companyId: Id): Promise<SupplyArrival> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<SupplyArrival>(response)
}

/** 服务端计算的可执行动作（按钮显隐唯一来源） */
export async function getArrivalActions(id: Id, companyId: Id): Promise<ArrivalActionCode[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/actions`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  const rows = normalizeRows<unknown>(unwrapResponse<unknown>(response))
  return rows.filter((item): item is ArrivalActionCode => typeof item === 'string')
}

/** 验收候选：存在「实到 > 已验」明细的到货单（验收页选单用） */
export async function listAcceptanceCandidates(params: {
  companyId: Id
  taskId?: Id
  limit?: number
}): Promise<SupplyArrival[]> {
  const response = await request({
    url: `${BASE_URL}/acceptance-candidates`,
    method: 'get',
    params: {
      companyId: requireCompany(params.companyId),
      taskId: params.taskId,
      limit: params.limit ?? 20
    }
  })
  return normalizeRows<SupplyArrival>(unwrapResponse<unknown>(response))
}

// ---------------------------------------------------------------- 登记

export async function createArrival(data: ArrivalUpsertPayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

/** 编辑仅限「已登记且完全未验」的到货单（服务端二次校验状态） */
export async function updateArrival(id: Id, data: ArrivalUpdatePayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: { ...data, id, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}

/** 作废（唯一状态动作端点；到货无提交/审核环节） */
export async function cancelArrival(
  id: Id,
  params: { companyId: Id; version: number; reason: string }
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      reason: params.reason
    },
    headers: idempotentHeaders()
  })
}

// ---------------------------------------------------------------- 错误判定

/**
 * 版本冲突判定：HTTP/业务码 409，或后端「已被他人修改/并发冲突」文案。
 * 页面把「出错即刷新」作为兜底，本函数只用于收敛提示文案。
 */
export function isArrivalVersionConflict(error: unknown): boolean {
  const normalized = normalizeError(error)
  if (normalized.httpStatus === 409 || normalized.code === '409') {
    return true
  }
  return normalized.message.includes('已被他人修改') || normalized.message.includes('并发冲突')
}
