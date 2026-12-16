import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  BelongingApproveParams,
  BelongingCheckPayload,
  BelongingCreatePayload,
  BelongingPage,
  BelongingQueryParams,
  BelongingVO,
  Id,
  VisitorCheckinOption
} from '@/types/gad/visitor/belonging'

/**
 * GAD-05 访客管理 - 物品登记 API（后端 `/gad/visitor/belonging`）。
 *
 * 契约要点：
 * - 列表 `GET /list`（分页）；详情 `GET /{id}`（含 events）；
 * - 登记 `POST`（body，数量为字符串小数）；
 * - 批准 `POST /{id}/approve` 为 query 参数（companyId/version/result/remark）；
 * - 进出校验 `POST /{id}/check` 为 body（含 version）；
 * - 写接口统一带 `Idempotency-Key`，每次动作生成新键；
 * - `checkin:list` 下拉复用 `/gad/visitor/checkin/list`（pageSize=200）。
 */

const BASE_URL = '/gad/visitor/belonging'
const CHECKIN_LIST_URL = '/gad/visitor/checkin/list'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

export function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，访客物品登记必须按公司隔离查询')
  }
  return value
}

/** Idempotency-Key：浏览器原生 UUID v4，无则退化时间戳+随机串 */
function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-vb-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listBelongings(query: BelongingQueryParams): Promise<BelongingPage> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...query, companyId }
  })
  return normalizePage<BelongingVO>(unwrapResponse<unknown>(response))
}

export async function getBelonging(id: Id, companyId: Id): Promise<BelongingVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<BelongingVO>(response)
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

// ---------------------------------------------------------------- 登记 / 批准 / 校验

export async function createBelonging(data: BelongingCreatePayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

export async function approveBelonging(id: Id, params: BelongingApproveParams): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/approve`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      result: params.result,
      remark: params.remark
    },
    headers: idempotentHeaders()
  })
}

export async function checkBelonging(id: Id, data: BelongingCheckPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/check`,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}
