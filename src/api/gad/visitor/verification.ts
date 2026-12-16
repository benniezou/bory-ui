import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  Id,
  VisitorVerificationMatchPayload,
  VisitorVerificationMatchResult,
  VisitorVerificationQueryParams,
  VisitorVerificationVO,
  VisitorVerificationVerifyPayload,
  VisitorVerificationVerifyResult
} from '@/types/gad/visitor/verification'

/**
 * GAD-05 访客核验 API（后端 `/gad/visitor/verification`）。
 *
 * 契约要点：
 * - `GET /list` 返回已确认来访单候选（含 guests 概要，手机号已脱敏）；
 * - `POST /match` 按证件号匹配档案，restricted=true 表示命中限制名单；
 * - `POST /verify` 确认核验建档，带 `Idempotency-Key` 请求头，每次动作生成新键。
 */

const BASE_URL = '/gad/visitor/verification'

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，访客核验必须按公司隔离查询')
  }
  return value
}

/** Idempotency-Key：浏览器原生 UUID v4，无则退化时间戳+随机串 */
function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-visitor-vf-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listVerifications(
  query: VisitorVerificationQueryParams
): Promise<PageResult<VisitorVerificationVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...query, companyId }
  })
  return normalizePage<VisitorVerificationVO>(unwrapResponse<unknown>(response))
}

// ---------------------------------------------------------------- 匹配 / 核验

export async function matchVisitor(
  data: VisitorVerificationMatchPayload
): Promise<VisitorVerificationMatchResult> {
  const response = await request({
    url: `${BASE_URL}/match`,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<VisitorVerificationMatchResult>(response)
}

export async function verifyVisitor(
  data: VisitorVerificationVerifyPayload
): Promise<VisitorVerificationVerifyResult> {
  const response = await request({
    url: `${BASE_URL}/verify`,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<VisitorVerificationVerifyResult>(response)
}
