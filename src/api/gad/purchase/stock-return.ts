import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type {
  Id,
  StockReturn,
  StockReturnActionCode,
  StockReturnPage,
  StockReturnQueryParams,
  StockReturnReviewInput,
  StockReturnUpsertPayload
} from '@/types/gad/purchase/stock-return'

/**
 * GAD-02.2.3 库存退库 API（后端 `SupplyReturnController`，基路径 `/gad/supply/return`）。
 *
 * 契约要点：
 * - 本线只创建 STOCK_RETURN；ACCEPTANCE_RETURN 属到货验收线，只读展示；
 * - 双状态动作独立端点：submit → review（入库检查，检查段数量在此写入）→ confirm（过账）；
 * - 写接口带 `Idempotency-Key`；按钮显隐只认后端 `availableActions`。
 */

const BASE_URL = '/gad/supply/return'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = String(companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，退库单必须按公司隔离查询')
  }
  return value
}

function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-sr-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listStockReturns(query: StockReturnQueryParams): Promise<StockReturnPage> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...query, companyId: requireCompany(query.companyId) }
  })
  return normalizePage<StockReturn>(unwrapResponse<unknown>(response))
}

export async function getStockReturn(id: Id, companyId: Id): Promise<StockReturn> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<StockReturn>(response)
}

export async function getStockReturnActions(id: Id, companyId: Id): Promise<StockReturnActionCode[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/actions`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  const rows = normalizeRows<unknown>(unwrapResponse<unknown>(response))
  return rows.filter((item): item is StockReturnActionCode => typeof item === 'string')
}

// ---------------------------------------------------------------- 单据维护

export async function createStockReturn(data: StockReturnUpsertPayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

export async function updateStockReturn(id: Id, data: StockReturnUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}

// ---------------------------------------------------------------- 状态动作

async function postAction(
  id: Id,
  action: string,
  params: { companyId: Id; reason?: string }
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/${action}`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      ...(params.reason ? { reason: params.reason } : {})
    },
    headers: idempotentHeaders()
  })
}

export function submitStockReturn(id: Id, companyId: Id): Promise<void> {
  return postAction(id, 'submit', { companyId })
}

/** 入库检查：body 为逐行检查结论，comment 走 query 参数 */
export async function reviewStockReturn(
  id: Id,
  companyId: Id,
  lines: StockReturnReviewInput[],
  comment?: string
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/review`,
    method: 'post',
    params: {
      companyId: requireCompany(companyId),
      ...(comment ? { comment } : {})
    },
    data: lines,
    headers: idempotentHeaders()
  })
}

/** 库存确认过账：三分类回补 + 流水 + 原单行回写（单事务） */
export function confirmStockReturn(id: Id, companyId: Id): Promise<void> {
  return postAction(id, 'confirm', { companyId })
}

export function cancelStockReturn(id: Id, companyId: Id, reason: string): Promise<void> {
  return postAction(id, 'cancel', { companyId, reason })
}

export async function removeStockReturn(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'delete',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}
