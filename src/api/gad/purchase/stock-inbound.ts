import request from '@/utils/request'

import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type {
  Id,
  StockInboundActionCode,
  StockInboundPage,
  StockInboundQueryParams,
  StockInboundUpsertPayload
} from '@/types/gad/purchase/stock-inbound'

/**
 * GAD-02.1.7 行政库存入库 API（后端 `SupplyInboundController`，基路径 `/gad/supply/stock/inbound`）。
 *
 * 契约要点：
 * - 来源只能是已过审核维度的验收单（`status = ACCEPTED`），服务端二次校验，前端不做状态推断；
 * - 提交人 ≠ 确认人：`confirm` 由服务端拿 `operator_id` 与当前登录人比对并拒绝自审；
 * - `confirm` 在同一事务内完成主表 CAS → 明细 → 余额 UPSERT → 库存流水 → 审计留痕，
 *   失败整体回滚，前端出错只提示「已回滚，请刷新后重试」；
 * - `POST` 幂等：同一验收单重复建单会命中唯一键，服务端返回已有单据或友好报错。
 */

const BASE_URL = '/gad/supply/stock/inbound'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，入库单必须按公司隔离查询')
  }
  return value
}

function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-si-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listStockInbounds(query: StockInboundQueryParams): Promise<StockInboundPage> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...query, companyId }
  })
  return normalizePage<StockInboundPage['rows'][number]>(unwrapResponse<unknown>(response)) as unknown as StockInboundPage
}

export async function getStockInbound(id: Id, companyId: Id): Promise<StockInboundPage['rows'][number]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<StockInboundPage['rows'][number]>(response)
}

export async function getStockInboundActions(
  id: Id,
  companyId: Id
): Promise<StockInboundActionCode[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/actions`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  const rows = normalizeRows<unknown>(unwrapResponse<unknown>(response))
  return rows.filter((item): item is StockInboundActionCode => typeof item === 'string')
}

// ---------------------------------------------------------------- 建单

/** 由验收单生成入库草稿（不传 lines 则整单可入库量一次入完） */
export async function createStockInbound(data: StockInboundUpsertPayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

// ---------------------------------------------------------------- 状态动作

export interface StockInboundActionParams {
  companyId: Id
  version: number
  reason?: string
  remark?: string
}

async function postAction(
  id: Id,
  action: string,
  params: StockInboundActionParams
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/${action}`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      ...(params.reason ? { reason: params.reason } : {}),
      ...(params.remark ? { remark: params.remark } : {})
    },
    headers: idempotentHeaders()
  })
}

/** 提交确认（review_status → PENDING） */
export function submitStockInbound(id: Id, params: StockInboundActionParams): Promise<void> {
  return postAction(id, 'submit', params)
}

/** 确认过账（同事务写余额与库存流水；确认人不得是提交人） */
export function confirmStockInbound(id: Id, params: StockInboundActionParams): Promise<void> {
  return postAction(id, 'confirm', params)
}

/** 驳回确认（回到草稿，可修改后重新提交） */
export function rejectStockInbound(id: Id, params: StockInboundActionParams): Promise<void> {
  return postAction(id, 'reject', params)
}

/** 作废草稿 */
export function cancelStockInbound(id: Id, params: StockInboundActionParams): Promise<void> {
  return postAction(id, 'cancel', params)
}

// ---------------------------------------------------------------- 错误判定

export function isInboundVersionConflict(error: unknown): boolean {
  const normalized = normalizeError(error)
  if (normalized.httpStatus === 409 || normalized.code === '409') {
    return true
  }
  return normalized.message.includes('已被他人修改') || normalized.message.includes('并发冲突')
}

/** 自审拦截（IN-X05）：后端文案含「不能确认本人提交的入库单」 */
export function isInboundSelfReviewError(error: unknown): boolean {
  return normalizeError(error).message.includes('本人提交的入库单')
}
