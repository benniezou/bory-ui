import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type {
  CheckoutCreatePayload,
  CheckoutPage,
  CheckoutQueryParams,
  CheckoutVO,
  Id,
  OverdueVerifyPayload,
  PendingOverdueVO,
  VisitorCheckinOption
} from '@/types/gad/visitor/checkout'

/**
 * GAD-05 访客管理 - 离访登记 API（后端 `/gad/visitor/checkout`）。
 *
 * 契约要点：
 * - 列表 `GET /list`（分页）；详情 `GET /{id}`（含 checks）；
 * - 超时未离厂 `GET /pending-overdue` 为纯数组；
 * - 登记离厂 `POST`（body，含 checks 明细，checkoutAt 可空=当前）；
 * - 超时核实 `POST /overdue-verify`（body，remark 必填）；
 * - 写接口统一带 `Idempotency-Key`，每次动作生成新键；
 * - `checkin:list` 下拉复用 `/gad/visitor/checkin/list`（pageSize=200）。
 */

const BASE_URL = '/gad/visitor/checkout'
const CHECKIN_LIST_URL = '/gad/visitor/checkin/list'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，访客离访登记必须按公司隔离查询')
  }
  return value
}

/** Idempotency-Key：浏览器原生 UUID v4，无则退化时间戳+随机串 */
function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-vc-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listCheckouts(query: CheckoutQueryParams): Promise<CheckoutPage> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...query, companyId }
  })
  return normalizePage<CheckoutVO>(unwrapResponse<unknown>(response))
}

export async function getCheckout(id: Id, companyId: Id): Promise<CheckoutVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<CheckoutVO>(response)
}

/** 超时未离厂清单（纯数组） */
export async function listPendingOverdue(companyId: Id): Promise<PendingOverdueVO[]> {
  const response = await request({
    url: `${BASE_URL}/pending-overdue`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return normalizeRows<PendingOverdueVO>(unwrapResponse<unknown>(response))
}

/** 入访登记下拉（仅当用户具备 `gad:visitor:checkin:list` 权限时由页面调用） */
export async function listVisitorCheckinOptions(companyId: Id): Promise<VisitorCheckinOption[]> {
  const response = await request({
    url: CHECKIN_LIST_URL,
    method: 'get',
    params: { companyId: requireCompany(companyId), pageNum: 1, pageSize: 200 }
  })
  return normalizePage<VisitorCheckinOption>(unwrapResponse<unknown>(response)).rows
}

// ---------------------------------------------------------------- 登记离厂 / 超时核实

export async function createCheckout(data: CheckoutCreatePayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

export async function verifyOverdueCheckout(data: OverdueVerifyPayload): Promise<Id> {
  const response = await request({
    url: `${BASE_URL}/overdue-verify`,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}
