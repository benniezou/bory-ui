import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  Id,
  VisitorAccessEventQueryParams,
  VisitorAccessEventReportPayload,
  VisitorAccessEventVO
} from '@/types/gad/visitor/pass'

/**
 * GAD-05 访客门禁事件 API（后端 `/gad/visitor/access-event`）。
 *
 * 契约要点：
 * - `GET /list` 分页查询通行事件（checkinId / passId / locationId / direction / accessResult / 日期范围）；
 * - `POST` 上报通行事件（人工补录或设备事件），带 `Idempotency-Key` 请求头。
 */

const BASE_URL = '/gad/visitor/access-event'

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，门禁事件必须按公司隔离查询')
  }
  return value
}

/** Idempotency-Key：浏览器原生 UUID v4，无则退化时间戳+随机串 */
function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-visitor-ae-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listAccessEvents(
  query: VisitorAccessEventQueryParams
): Promise<PageResult<VisitorAccessEventVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...query, companyId }
  })
  return normalizePage<VisitorAccessEventVO>(unwrapResponse<unknown>(response))
}

// ---------------------------------------------------------------- 上报

export async function reportAccessEvent(data: VisitorAccessEventReportPayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}
