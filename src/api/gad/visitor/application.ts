import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  Id,
  VisitorApplicationConfirmParams,
  VisitorApplicationQueryParams,
  VisitorApplicationUpdatePayload,
  VisitorApplicationUpsertPayload,
  VisitorApplicationVO
} from '@/types/gad/visitor/application'
import type { VisitorAppointmentPage } from '@/types/gad/visitor/appointment'

/**
 * GAD-05.3 来访申请 API（后端 `VisitorApplicationController`，基路径 `/gad/visitor/application`）。
 *
 * 契约要点：
 * - 申请与预约共用来访单表，创建 body 可带 sourceType（APPLICATION / WALK_IN，缺省 APPLICATION）；
 * - 提交 / 取消 / 确认的 companyId、version（及 reason / decision / comment）均为 query 参数；
 * - 确认非 APPROVED 时 comment 必填（前端校验 + 服务端强校验）；
 * - 写接口带 Idempotency-Key 请求头，每次动作生成新键。
 */

const BASE_URL = '/gad/visitor/application'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，来访申请必须按公司隔离查询')
  }
  return value
}

function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-vap-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

/** 后端创建端点返回 Long，统一转 string 避免 JS 精度与类型口径不一致 */
function toId(value: Id | number | null | undefined): Id {
  return value === null || value === undefined ? '' : String(value)
}

// ---------------------------------------------------------------- 查询

export async function listVisitorApplications(
  query: VisitorApplicationQueryParams
): Promise<VisitorAppointmentPage> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      ...query,
      companyId,
      sourceType: query.sourceType || undefined
    }
  })
  return normalizePage<VisitorApplicationVO>(unwrapResponse<unknown>(response))
}

export async function getVisitorApplication(id: Id, companyId: Id): Promise<VisitorApplicationVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VisitorApplicationVO>(response)
}

// ---------------------------------------------------------------- 写入

export async function createVisitorApplication(
  data: VisitorApplicationUpsertPayload
): Promise<Id> {
  const companyId = requireCompany(data.companyId)
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId },
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | number>(response))
}

export async function updateVisitorApplication(
  id: Id,
  data: VisitorApplicationUpdatePayload
): Promise<void> {
  const companyId = requireCompany(data.companyId)
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: { ...data, companyId },
    headers: idempotentHeaders()
  })
}

/** 变更：body 带完整 payload + companyId + version，成功后服务端将单据退回待审核 */
export async function changeVisitorApplication(
  id: Id,
  data: VisitorApplicationUpdatePayload
): Promise<void> {
  const companyId = requireCompany(data.companyId)
  await request({
    url: `${BASE_URL}/${idPath(id)}/change`,
    method: 'post',
    data: { ...data, companyId },
    headers: idempotentHeaders()
  })
}

export async function submitVisitorApplication(
  id: Id,
  params: { companyId: Id; version: number }
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/submit`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version
    },
    headers: idempotentHeaders()
  })
}

export async function cancelVisitorApplication(
  id: Id,
  params: { companyId: Id; version: number; reason: string }
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      reason: params.reason
    },
    headers: idempotentHeaders()
  })
}

export async function confirmVisitorApplication(
  id: Id,
  params: VisitorApplicationConfirmParams
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      decision: params.decision,
      ...(params.comment !== undefined && params.comment !== ''
        ? { comment: params.comment }
        : {})
    },
    headers: idempotentHeaders()
  })
}
