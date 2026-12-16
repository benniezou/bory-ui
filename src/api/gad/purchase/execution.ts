import request from '@/utils/request'

import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type {
  ExecutionActionCode,
  ExecutionPage,
  ExecutionQueryParams,
  ExecutionUpdatePayload,
  ExecutionUpsertPayload,
  Id,
  SupplyPurchaseExecution
} from '@/types/gad/purchase/execution'

/**
 * GAD-02.1.5 行政采购执行 API（后端 `SupplyExecutionController`，基路径 `/gad/supply/execution`）。
 *
 * 契约要点：
 * - 状态动作各走各的端点（submit/confirm/return/cancel/reverse/link-order），无通用 updateStatus；
 * - 动作参数（companyId/version/reason/poRefNo）一律 query（`@RequestParam`）；
 * - 写接口带 `Idempotency-Key` 请求头；红冲返回新负数执行单 ID；
 * - DIRECT 类型的三重校验/拆单三式由服务端裁决，拒绝信息标明触发规则，原样展示；
 * - `GET /{id}/actions` 是按钮显隐唯一来源（LINK_ORDER 仅 ORDER 且未回填时下发）。
 */

const BASE_URL = '/gad/supply/execution'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，采购执行必须按公司隔离查询')
  }
  return value
}

/** Idempotency-Key：浏览器原生 UUID v4，无则退化时间戳+随机串 */
function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-ex-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listExecutions(query: ExecutionQueryParams): Promise<ExecutionPage> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...query, companyId }
  })
  return normalizePage<SupplyPurchaseExecution>(unwrapResponse<unknown>(response))
}

export async function getExecution(id: Id, companyId: Id): Promise<SupplyPurchaseExecution> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<SupplyPurchaseExecution>(response)
}

export async function getExecutionActions(
  id: Id,
  companyId: Id
): Promise<ExecutionActionCode[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/actions`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  const rows = normalizeRows<unknown>(unwrapResponse<unknown>(response))
  return rows.filter((item): item is ExecutionActionCode => typeof item === 'string')
}

// ---------------------------------------------------------------- 登记/编辑

/** 登记执行单（草稿）；服务端做直采三重校验 + 拆单三式，拒绝即抛错 */
export async function createExecution(data: ExecutionUpsertPayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

/** 修改（仅草稿；明细整体重建，单号不变） */
export async function updateExecution(id: Id, data: ExecutionUpdatePayload): Promise<void> {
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
  params: Record<string, unknown>
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/${action}`,
    method: 'post',
    params: { ...params, companyId: requireCompany(String(params.companyId ?? '')) },
    headers: idempotentHeaders()
  })
}

/** 提交（占用量守卫：同任务行未确认合计不得超过分派量） */
export function submitExecution(
  id: Id,
  params: { companyId: Id; version: number }
): Promise<void> {
  return postAction(id, 'submit', { ...params })
}

/** 确认执行：同事务回写请购明细已购量 + 任务状态重算 */
export function confirmExecution(
  id: Id,
  params: { companyId: Id; version: number }
): Promise<void> {
  return postAction(id, 'confirm', { ...params })
}

/** 退回（SUBMITTED→DRAFT，原因必填） */
export function returnExecution(
  id: Id,
  params: { companyId: Id; version: number; reason: string }
): Promise<void> {
  return postAction(id, 'return', { ...params })
}

/** 取消（仅 DRAFT/SUBMITTED；已确认须走红冲） */
export function cancelExecution(
  id: Id,
  params: { companyId: Id; version: number; reason: string }
): Promise<void> {
  return postAction(id, 'cancel', { ...params })
}

/** 红冲：生成负数冲销执行单（整单、一单一次），返回新单 ID */
export async function reverseExecution(
  id: Id,
  params: { companyId: Id; version: number; reason: string }
): Promise<Id> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/reverse`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      reason: params.reason
    },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

/** 回填采购订单号（ORDER 类型专属，po_sync_status → SYNCED） */
export function linkExecutionOrder(
  id: Id,
  params: { companyId: Id; version: number; poRefNo: string }
): Promise<void> {
  return postAction(id, 'link-order', { ...params })
}

// ---------------------------------------------------------------- 错误判定

/**
 * 版本冲突判定：HTTP/业务码 409，或后端「已被他人修改」文案；
 * 页面据此刷新最新状态后引导重试。
 */
export function isExecutionVersionConflict(error: unknown): boolean {
  const normalized = normalizeError(error)
  if (normalized.httpStatus === 409 || normalized.code === '409') {
    return true
  }
  return normalized.message.includes('已被他人修改')
}

/** 直采校验拒绝（三重约束/拆单三式）：后端文案以【规则】开头 */
export function isDirectRuleRejected(error: unknown): boolean {
  return normalizeError(error).message.includes('【')
}
