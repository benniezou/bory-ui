import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  Id,
  VisitorAppointmentPage,
  VisitorAppointmentQueryParams,
  VisitorAppointmentUpdatePayload,
  VisitorAppointmentUpsertPayload,
  VisitorAppointmentVO
} from '@/types/gad/visitor/appointment'

/**
 * GAD-05.2 来访预约 API（后端 `VisitorAppointmentController`，基路径 `/gad/visitor/appointment`）。
 *
 * 契约要点：
 * - 草稿保存、提交、变更、取消各走各的端点，没有通用改状态入口；
 * - `submit / cancel` 的 companyId、version、reason 均为 query 参数；
 * - `change` 走 POST body（payload + companyId + version），成功后单据退回待审核；
 * - 写接口带 Idempotency-Key 请求头，每次动作生成新键。
 */

const BASE_URL = '/gad/visitor/appointment'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，来访预约必须按公司隔离查询')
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

export async function listVisitorAppointments(
  query: VisitorAppointmentQueryParams
): Promise<VisitorAppointmentPage> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...query, companyId }
  })
  return normalizePage<VisitorAppointmentVO>(unwrapResponse<unknown>(response))
}

export async function getVisitorAppointment(id: Id, companyId: Id): Promise<VisitorAppointmentVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VisitorAppointmentVO>(response)
}

// ---------------------------------------------------------------- 写入

export async function createVisitorAppointment(data: VisitorAppointmentUpsertPayload): Promise<Id> {
  const companyId = requireCompany(data.companyId)
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId },
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | number>(response))
}

export async function updateVisitorAppointment(
  id: Id,
  data: VisitorAppointmentUpdatePayload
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
export async function changeVisitorAppointment(
  id: Id,
  data: VisitorAppointmentUpdatePayload
): Promise<void> {
  const companyId = requireCompany(data.companyId)
  await request({
    url: `${BASE_URL}/${idPath(id)}/change`,
    method: 'post',
    data: { ...data, companyId },
    headers: idempotentHeaders()
  })
}

export async function submitVisitorAppointment(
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

export async function cancelVisitorAppointment(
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
