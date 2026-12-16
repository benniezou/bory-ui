import request from '@/utils/request'

import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type {
  AcceptanceActionCode,
  AcceptancePage,
  AcceptanceQueryParams,
  AcceptanceUpdatePayload,
  AcceptanceUpsertPayload,
  Id,
  SupplyAcceptance
} from '@/types/gad/purchase/acceptance'

/**
 * GAD-02.1.6 验收 API（后端 `SupplyAcceptanceController`，基路径 `/gad/supply/acceptance`）。
 *
 * 契约要点：
 * - 验收单表是 `gad_receipt`，与到货登记是两张单、两套状态机（GAD-02.1.6 §3）；
 * - 服务端强校验 `receivedQty = qualifiedQty + unqualifiedQty`，不等直接拒绝，前端不做兜底改写；
 * - 状态动作各自独立端点（submit / review / reject / cancel），均为 `@RequestParam`；
 * - 自审禁止：`need_review = '1'` 时复核人不得是登记/提交人，服务端校验；
 * - 写接口带 `Idempotency-Key`，`GET /{id}/actions` 是按钮显隐唯一依据。
 */

const BASE_URL = '/gad/supply/acceptance'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，验收单必须按公司隔离查询')
  }
  return value
}

function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-ac-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listAcceptances(query: AcceptanceQueryParams): Promise<AcceptancePage> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...query, companyId }
  })
  return normalizePage<SupplyAcceptance>(unwrapResponse<unknown>(response))
}

export async function getAcceptance(id: Id, companyId: Id): Promise<SupplyAcceptance> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<SupplyAcceptance>(response)
}

export async function getAcceptanceActions(id: Id, companyId: Id): Promise<AcceptanceActionCode[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/actions`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  const rows = normalizeRows<unknown>(unwrapResponse<unknown>(response))
  return rows.filter((item): item is AcceptanceActionCode => typeof item === 'string')
}

/** 可入库验收单：status=ACCEPTED 且未整单入库（入库页选单用） */
export async function listInboundableAcceptances(params: {
  companyId: Id
  arrivalId?: Id
  limit?: number
}): Promise<SupplyAcceptance[]> {
  const response = await request({
    url: `${BASE_URL}/inboundable`,
    method: 'get',
    params: {
      companyId: requireCompany(params.companyId),
      arrivalId: params.arrivalId,
      limit: params.limit ?? 20
    }
  })
  return normalizeRows<SupplyAcceptance>(unwrapResponse<unknown>(response))
}

// ---------------------------------------------------------------- 建档 / 编辑

export async function createAcceptance(data: AcceptanceUpsertPayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

/** 草稿重建明细（后端权限码沿用 ACCEPTANCE_ADD，模块内没有独立的 EDIT 码） */
export async function updateAcceptance(id: Id, data: AcceptanceUpdatePayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: { ...data, id, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}

// ---------------------------------------------------------------- 状态动作

export interface AcceptanceActionParams {
  companyId: Id
  version: number
  reason?: string
  comment?: string
  reviewResult?: string
}

async function postAction(id: Id, action: string, params: AcceptanceActionParams): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/${action}`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      ...(params.reason ? { reason: params.reason } : {}),
      ...(params.comment ? { comment: params.comment } : {}),
      ...(params.reviewResult ? { reviewResult: params.reviewResult } : {})
    },
    headers: idempotentHeaders()
  })
}

/** 提交复核（DRAFT → SUBMITTED） */
export function submitAcceptance(id: Id, params: AcceptanceActionParams): Promise<void> {
  return postAction(id, 'submit', params)
}

/** 复核通过（SUBMITTED → ACCEPTED，回写到货与请购数量链） */
export function reviewAcceptance(id: Id, params: AcceptanceActionParams): Promise<void> {
  return postAction(id, 'review', params)
}

/** 复核驳回（SUBMITTED → REJECTED；到货单回到可重新验收） */
export function rejectAcceptance(id: Id, params: AcceptanceActionParams): Promise<void> {
  return postAction(id, 'reject', params)
}

/** 作废（仅草稿/待复核可用） */
export function cancelAcceptance(id: Id, params: AcceptanceActionParams): Promise<void> {
  return postAction(id, 'cancel', params)
}

// ---------------------------------------------------------------- 错误判定

export function isAcceptanceVersionConflict(error: unknown): boolean {
  const normalized = normalizeError(error)
  if (normalized.httpStatus === 409 || normalized.code === '409') {
    return true
  }
  return normalized.message.includes('已被他人修改') || normalized.message.includes('并发冲突')
}

/** 超出到货未验数量（ACC-X04）：后端文案「超出到货未验数量」 */
export function isAcceptanceOverQtyError(error: unknown): boolean {
  return normalizeError(error).message.includes('超出到货未验数量')
}
