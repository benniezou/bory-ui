import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  Id,
  VisitorExceptionCreatePayload,
  VisitorExceptionPage,
  VisitorExceptionProcessParams,
  VisitorExceptionQueryParams,
  VisitorExceptionResolveParams,
  VisitorExceptionVO,
  VisitorExceptionVerifyParams
} from '@/types/gad/visitor/exception'

/**
 * GAD-05 访客管理 - 异常事件 API（后端 `/gad/visitor/exception`）。
 *
 * 契约要点：
 * - 列表 `GET /list`（分页）；详情 `GET /{id}`；
 * - 登记异常 `POST`（body）；
 * - 处理/解决/关闭验证 `POST /{id}/process|resolve|verify` 均为 query 参数（含 version）；
 * - 写接口统一带 `Idempotency-Key`，每次动作生成新键。
 */

const BASE_URL = '/gad/visitor/exception'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，访客异常事件必须按公司隔离查询')
  }
  return value
}

/** Idempotency-Key：浏览器原生 UUID v4，无则退化时间戳+随机串 */
function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-vx-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listExceptions(query: VisitorExceptionQueryParams): Promise<VisitorExceptionPage> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...query, companyId }
  })
  return normalizePage<VisitorExceptionVO>(unwrapResponse<unknown>(response))
}

export async function getException(id: Id, companyId: Id): Promise<VisitorExceptionVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VisitorExceptionVO>(response)
}

// ---------------------------------------------------------------- 登记 / 动作

export async function createException(data: VisitorExceptionCreatePayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

export async function processException(id: Id, params: VisitorExceptionProcessParams): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/process`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      assignedTo: params.assignedTo
    },
    headers: idempotentHeaders()
  })
}

export async function resolveException(id: Id, params: VisitorExceptionResolveParams): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/resolve`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      resolution: params.resolution
    },
    headers: idempotentHeaders()
  })
}

export async function verifyException(id: Id, params: VisitorExceptionVerifyParams): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/verify`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      comment: params.comment
    },
    headers: idempotentHeaders()
  })
}
