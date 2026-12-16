import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  Id,
  VisitorAppointmentOption,
  VisitorReceptionQueryParams,
  VisitorReceptionUpdatePayload,
  VisitorReceptionUpsertPayload,
  VisitorReceptionVO
} from '@/types/gad/visitor/reception'

/**
 * GAD-05 接待安排 API（后端 `/gad/visitor/reception`）。
 *
 * 契约要点：
 * - 列表分页返回 ReceptionVO；详情 `/{id}` 含 staff；
 * - 新建 POST body 含 staff 嵌套数组；编辑 PUT 携带 version；
 * - 动作端点 start / complete / cancel 均为 query 参数（companyId + version + result/reason）；
 * - `listAppointmentOptions` 供接待表单加载已确认预约下拉（`/gad/visitor/appointment/list`），
 *   放在本文件以保持接待页独立可用；
 * - 写接口带 `Idempotency-Key` 请求头，每次动作生成新键。
 */

const BASE_URL = '/gad/visitor/reception'
const APPOINTMENT_BASE_URL = '/gad/visitor/appointment'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，接待安排必须按公司隔离查询')
  }
  return value
}

/** Idempotency-Key：浏览器原生 UUID v4，无则退化时间戳+随机串 */
function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-visitor-rc-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listReceptions(
  query: VisitorReceptionQueryParams
): Promise<PageResult<VisitorReceptionVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...query, companyId }
  })
  return normalizePage<VisitorReceptionVO>(unwrapResponse<unknown>(response))
}

export async function getReception(id: Id, companyId: Id): Promise<VisitorReceptionVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VisitorReceptionVO>(response)
}

/** 预约下拉：仅取接待表单需要的 id / appointmentNo / visitSubject / visitorName */
export async function listAppointmentOptions(params: {
  companyId: Id
  pageNum?: number
  pageSize?: number
}): Promise<VisitorAppointmentOption[]> {
  const response = await request({
    url: `${APPOINTMENT_BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(params.companyId),
      pageNum: params.pageNum ?? 1,
      pageSize: params.pageSize ?? 200
    }
  })
  return normalizePage<VisitorAppointmentOption>(unwrapResponse<unknown>(response)).rows
}

// ---------------------------------------------------------------- 新建 / 编辑

export async function createReception(data: VisitorReceptionUpsertPayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

export async function updateReception(
  id: Id,
  data: VisitorReceptionUpdatePayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}

// ---------------------------------------------------------------- 状态动作

export async function startReception(
  id: Id,
  params: { companyId: Id; version: number }
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/start`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version
    },
    headers: idempotentHeaders()
  })
}

export async function completeReception(
  id: Id,
  params: { companyId: Id; version: number; result: string }
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/complete`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      result: params.result
    },
    headers: idempotentHeaders()
  })
}

export async function cancelReception(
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
