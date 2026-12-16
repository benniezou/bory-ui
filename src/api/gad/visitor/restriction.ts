import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  Id,
  VisitorRestrictionConfirmParams,
  VisitorRestrictionCreatePayload,
  VisitorRestrictionExtendPayload,
  VisitorRestrictionPage,
  VisitorRestrictionQueryParams,
  VisitorRestrictionReasonParams,
  VisitorRestrictionVO
} from '@/types/gad/visitor/restriction'

/**
 * GAD-05 访客管理 - 限制名单 API（后端 `/gad/visitor/restriction`）。
 *
 * 契约要点：
 * - 列表 `GET /list`（分页）；详情 `GET /{id}`（含 reviews）；
 * - 申请限制 `POST`（body）；
 * - 复核确认 `POST /{id}/confirm`（query：companyId/version/note 可选）；
 * - 驳回/撤销 `POST /{id}/reject|revoke`（query：companyId/version/reason 必填）；
 * - 延期 `POST /{id}/extend`（body：companyId/version/newEffectiveTo/reason）；
 * - 写接口统一带 `Idempotency-Key`，每次动作生成新键。
 */

const BASE_URL = '/gad/visitor/restriction'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，访客限制名单必须按公司隔离查询')
  }
  return value
}

/** Idempotency-Key：浏览器原生 UUID v4，无则退化时间戳+随机串 */
function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-vr-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listRestrictions(query: VisitorRestrictionQueryParams): Promise<VisitorRestrictionPage> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...query, companyId }
  })
  return normalizePage<VisitorRestrictionVO>(unwrapResponse<unknown>(response))
}

export async function getRestriction(id: Id, companyId: Id): Promise<VisitorRestrictionVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VisitorRestrictionVO>(response)
}

// ---------------------------------------------------------------- 申请 / 复核 / 驳回 / 撤销 / 延期

export async function createRestriction(data: VisitorRestrictionCreatePayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

export async function confirmRestriction(id: Id, params: VisitorRestrictionConfirmParams): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      note: params.note
    },
    headers: idempotentHeaders()
  })
}

export async function rejectRestriction(id: Id, params: VisitorRestrictionReasonParams): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/reject`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      reason: params.reason
    },
    headers: idempotentHeaders()
  })
}

export async function revokeRestriction(id: Id, params: VisitorRestrictionReasonParams): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/revoke`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      reason: params.reason
    },
    headers: idempotentHeaders()
  })
}

export async function extendRestriction(id: Id, data: VisitorRestrictionExtendPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/extend`,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}
