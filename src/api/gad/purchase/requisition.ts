import request from '@/utils/request'

import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type {
  Id,
  RequisitionActionCode,
  RequisitionChangePayload,
  RequisitionPage,
  RequisitionQueryParams,
  RequisitionUpdatePayload,
  RequisitionUpsertPayload,
  SupplyRequisition
} from '@/types/gad/purchase/requisition'

/**
 * GAD-02.1.3 行政请购 API（后端 `SupplyRequisitionController`，基路径 `/gad/supply/requisition`）。
 *
 * 契约要点：
 * - 草稿保存/提交/撤回/审核通过/驳回/变更/取消/关闭各走独立端点，无通用 updateStatus；
 * - companyId/version 一律 query 参数（`@RequestParam`），变更请求走 JSON body（含 changeType/changeReason）；
 * - 写接口带 `Idempotency-Key` 请求头，每次用户动作生成新键，重放由服务端幂等表兜底；
 * - `GET /{id}/actions` 返回纯字符串数组，是按钮显隐的唯一依据；
 * - 提交闸门（物品非 ACTIVE 拒绝并列出行号与物品名）的报错文案直接展示给用户。
 */

const BASE_URL = '/gad/supply/requisition'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，行政请购必须按公司隔离查询')
  }
  return value
}

/** Idempotency-Key：浏览器原生 UUID v4，无则退化时间戳+随机串 */
function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-rq-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listRequisitions(query: RequisitionQueryParams): Promise<RequisitionPage> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...query, companyId }
  })
  return normalizePage<SupplyRequisition>(unwrapResponse<unknown>(response))
}

export async function getRequisition(id: Id, companyId: Id): Promise<SupplyRequisition> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<SupplyRequisition>(response)
}

/** 服务端计算的可执行动作（按钮显隐唯一来源） */
export async function getRequisitionActions(id: Id, companyId: Id): Promise<RequisitionActionCode[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/actions`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  const rows = normalizeRows<unknown>(unwrapResponse<unknown>(response))
  return rows.filter((item): item is RequisitionActionCode => typeof item === 'string')
}

// ---------------------------------------------------------------- 草稿

export async function createRequisition(data: RequisitionUpsertPayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

export async function updateRequisition(id: Id, data: RequisitionUpdatePayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}

// ---------------------------------------------------------------- 动作

async function postAction(
  id: Id,
  action: string,
  params: Record<string, string | number | undefined>
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/${action}`,
    method: 'post',
    params: {
      companyId: requireCompany(String(params.companyId ?? '')),
      version: params.version,
      ...Object.fromEntries(
        Object.entries(params).filter(
          ([key, value]) =>
            key !== 'companyId' && key !== 'version' && value !== undefined && value !== ''
        )
      )
    },
    headers: idempotentHeaders()
  })
}

export function submitRequisition(
  id: Id,
  params: { companyId: Id; version: number }
): Promise<void> {
  return postAction(id, 'submit', params)
}

/** 撤回：仅提交人可操作（服务端校验） */
export function withdrawRequisition(
  id: Id,
  params: { companyId: Id; version: number; reason?: string }
): Promise<void> {
  return postAction(id, 'withdraw', params)
}

/** 审核通过（批准量=请购量，审核人≠提交人，服务端校验） */
export function approveRequisition(
  id: Id,
  params: { companyId: Id; version: number; comment?: string }
): Promise<void> {
  return postAction(id, 'approve', params)
}

/** 驳回：意见必填 */
export function rejectRequisition(
  id: Id,
  params: { companyId: Id; version: number; comment: string }
): Promise<void> {
  return postAction(id, 'reject', params)
}

/** 变更：JSON body（含明细整单口径 + changeType/changeReason） */
export async function changeRequisition(id: Id, data: RequisitionChangePayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/change`,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}

/** 整单取消：仅审核通过且无下游数量引用（D03） */
export function cancelRequisition(
  id: Id,
  params: { companyId: Id; version: number; reason: string }
): Promise<void> {
  return postAction(id, 'cancel', params)
}

/** 关闭：仅已完结（D06 / REQ-X08 守卫在服务端） */
export function closeRequisition(
  id: Id,
  params: { companyId: Id; version: number; reason: string }
): Promise<void> {
  return postAction(id, 'close', params)
}

// ---------------------------------------------------------------- 错误判定

/** 版本冲突/状态冲突：request 拦截器可能吞掉业务 msg，页面统一「刷新后重试」 */
export function isRequisitionConflictError(error: unknown): boolean {
  const normalized = normalizeError(error)
  if (normalized.httpStatus === 409 || normalized.code === '409') {
    return true
  }
  return (
    normalized.message.includes('已被他人修改') ||
    normalized.message.includes('状态已变更') ||
    normalized.message.includes('并发')
  )
}
