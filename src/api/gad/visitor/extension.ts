import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  ExtensionApproveParams,
  ExtensionCreatePayload,
  ExtensionPage,
  ExtensionQueryParams,
  ExtensionVO,
  Id
} from '@/types/gad/visitor/extension'

/**
 * GAD-05 访客管理 - 访问延期 API（后端 `/gad/visitor/extension`）。
 *
 * 契约要点：
 * - 列表 `GET /list`（分页，query: companyId/checkinId/status）；
 * - 申请延期 `POST`（body: companyId/checkinId/requestedLeaveAt/extensionReason）；
 * - 审批 `POST /{id}/approve` 为 query 参数（companyId/version/decision/comment）；
 * - 写接口统一带 `Idempotency-Key`，每次动作生成新键。
 */

const BASE_URL = '/gad/visitor/extension'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，访问延期必须按公司隔离查询')
  }
  return value
}

/** Idempotency-Key：浏览器原生 UUID v4，无则退化时间戳+随机串 */
function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-ve-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listExtensions(query: ExtensionQueryParams): Promise<ExtensionPage> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...query, companyId }
  })
  return normalizePage<ExtensionVO>(unwrapResponse<unknown>(response))
}

// ---------------------------------------------------------------- 申请 / 审批

export async function createExtension(data: ExtensionCreatePayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

export async function approveExtension(id: Id, params: ExtensionApproveParams): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/approve`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      decision: params.decision,
      comment: params.comment
    },
    headers: idempotentHeaders()
  })
}
