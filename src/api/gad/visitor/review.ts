import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { Id, VisitorAppointmentPage } from '@/types/gad/visitor/appointment'
import type {
  VisitorReviewActionParams,
  VisitorReviewQueryParams,
  VisitorReviewVO
} from '@/types/gad/visitor/review'

/**
 * GAD-05.4 来访审核 API（后端 `VisitorReviewController`，基路径 `/gad/visitor/review`）。
 *
 * 契约要点：
 * - 列表 query 同预约（status 空 = 仅 SUBMITTED；status=ALL = 全部）；
 * - 详情与预约同构（含 guests / requirements / reviews）；
 * - 通过 / 驳回 / 退回拆成独立端点，companyId、version、comment 均为 query 参数，
 *   驳回与退回必须填写意见（服务端校验）；
 * - 写接口带 Idempotency-Key 请求头。
 */

const BASE_URL = '/gad/visitor/review'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，来访审核必须按公司隔离查询')
  }
  return value
}

function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-vrv-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listVisitorReviews(
  query: VisitorReviewQueryParams
): Promise<VisitorAppointmentPage> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...query, companyId }
  })
  return normalizePage<VisitorReviewVO>(unwrapResponse<unknown>(response))
}

export async function getVisitorReview(id: Id, companyId: Id): Promise<VisitorReviewVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VisitorReviewVO>(response)
}

// ---------------------------------------------------------------- 审核动作

async function postReviewAction(
  action: 'confirm' | 'reject' | 'return',
  id: Id,
  params: VisitorReviewActionParams
): Promise<void> {
  const companyId = requireCompany(params.companyId)
  const comment = params.comment ?? ''
  const query: Record<string, string | number> = {
    companyId,
    version: params.version
  }
  // confirm 的 comment 可选；reject / return 必须带 comment（空串也传，由服务端裁决）
  if (action !== 'confirm' || comment !== '') {
    query.comment = comment
  }
  await request({
    url: `${BASE_URL}/${idPath(id)}/${action}`,
    method: 'post',
    params: query,
    headers: idempotentHeaders()
  })
}

/** 审核通过：comment 可选 */
export async function confirmVisitorReview(id: Id, params: VisitorReviewActionParams): Promise<void> {
  await postReviewAction('confirm', id, params)
}

/** 审核驳回：comment 必填 */
export async function rejectVisitorReview(id: Id, params: VisitorReviewActionParams): Promise<void> {
  await postReviewAction('reject', id, params)
}

/** 退回修改：comment 必填 */
export async function returnVisitorReview(id: Id, params: VisitorReviewActionParams): Promise<void> {
  await postReviewAction('return', id, params)
}
