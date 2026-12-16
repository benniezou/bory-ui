import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  Id,
  VisitorPassCredentialVO,
  VisitorPassIssuePayload,
  VisitorPassQueryParams,
  VisitorPassVO
} from '@/types/gad/visitor/pass'

/**
 * GAD-05 访客通行证 API（后端 `/gad/visitor/pass`）。
 *
 * 契约要点：
 * - 列表分页返回 VisitorPassVO；详情 `/{id}` 含 locations/history；
 * - `GET /{id}/credential` 返回通行凭证（payload/signature 只读展示）；
 * - 发放 POST body 含 locations 嵌套数组；
 * - 动作端点 return / revoke / extend / lost 均为 query 参数且 version 必传；
 * - 写接口带 `Idempotency-Key` 请求头，每次动作生成新键。
 */

const BASE_URL = '/gad/visitor/pass'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，访客通行证必须按公司隔离查询')
  }
  return value
}

/** Idempotency-Key：浏览器原生 UUID v4，无则退化时间戳+随机串 */
function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-visitor-pass-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listPasses(
  query: VisitorPassQueryParams
): Promise<PageResult<VisitorPassVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...query, companyId }
  })
  return normalizePage<VisitorPassVO>(unwrapResponse<unknown>(response))
}

export async function getPass(id: Id, companyId: Id): Promise<VisitorPassVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VisitorPassVO>(response)
}

export async function getPassCredential(
  id: Id,
  companyId: Id
): Promise<VisitorPassCredentialVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/credential`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VisitorPassCredentialVO>(response)
}

// ---------------------------------------------------------------- 发放

export async function issuePass(data: VisitorPassIssuePayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

// ---------------------------------------------------------------- 状态动作

export async function returnPass(
  id: Id,
  params: { companyId: Id; version: number }
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/return`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version
    },
    headers: idempotentHeaders()
  })
}

export async function revokePass(
  id: Id,
  params: { companyId: Id; version: number; reason: string }
): Promise<void> {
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

export async function extendPass(
  id: Id,
  params: { companyId: Id; version: number; newValidTo: string; reason: string }
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/extend`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      newValidTo: params.newValidTo,
      reason: params.reason
    },
    headers: idempotentHeaders()
  })
}

export async function lostPass(
  id: Id,
  params: { companyId: Id; version: number; reason?: string }
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/lost`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      ...(params.reason !== undefined && params.reason !== '' ? { reason: params.reason } : {})
    },
    headers: idempotentHeaders()
  })
}
