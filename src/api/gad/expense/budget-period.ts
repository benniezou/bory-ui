import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  BudgetPeriodQuery,
  BudgetPeriodStatusPayload,
  BudgetPeriodUpsertPayload,
  BudgetPeriodVO
} from '@/types/gad/expense/budget-period'
import type { PageResult } from '@/types/gad/common/api'

/**
 * GAD-10 费用预算期间 API（`ExpenseBudgetPeriodController`，基路径 `/gad/expense/budget-period`）。
 *
 * - 状态仅 OPEN/CLOSED：创建默认 OPEN（不传 status），更新仅 OPEN 可改（不传 status），关闭通过 /status；
 * - periodCode 更新时不可变更；同公司日期区间不可重叠（由后端校验）；
 * - 所有写接口均携带生成的 Idempotency-Key（状态变更兼容 query + body 合并）。
 */

const BASE_URL = '/gad/expense/budget-period'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，无法访问费用预算期间接口')
  }
  return value
}

function requireId(value: Id | null | undefined, label: string): string {
  const text = value === null || value === undefined ? '' : String(value).trim()
  if (text === '') {
    throw new Error(`${label}不能为空`)
  }
  return text
}

function textOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function dateOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim().slice(0, 10)
  return text === '' ? null : text
}

function newIdempotencyKey(): string {
  const cryptoObj = globalThis.crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-ebp-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

export async function listBudgetPeriods(
  query: BudgetPeriodQuery
): Promise<PageResult<BudgetPeriodVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword?.trim() || undefined,
      periodType: query.periodType?.trim() || undefined,
      status: query.status?.trim() || undefined
    }
  })
  return normalizePage<BudgetPeriodVO>(unwrapResponse<unknown>(response))
}

export async function getBudgetPeriod(id: Id, companyId: Id): Promise<BudgetPeriodVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<BudgetPeriodVO>(response)
}

function buildUpsertBody(data: BudgetPeriodUpsertPayload): Record<string, unknown> {
  const companyId = requireCompany(data.companyId)
  return {
    companyId,
    periodCode: requireId(data.periodCode, '预算期间编码'),
    periodName: data.periodName.trim(),
    periodType: (data.periodType ?? '').trim().toUpperCase(),
    startDate: dateOrNull(data.startDate),
    endDate: dateOrNull(data.endDate),
    reason: textOrNull(data.reason)
  }
}

export async function createBudgetPeriod(data: BudgetPeriodUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    headers: idempotentHeaders(),
    data: buildUpsertBody(data)
  })
  return unwrapResponse<string>(response)
}

export async function updateBudgetPeriod(id: Id, data: BudgetPeriodUpsertPayload): Promise<void> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    headers: idempotentHeaders(),
    data: buildUpsertBody(data)
  })
  unwrapResponse<unknown>(response)
}

export async function changeBudgetPeriodStatus(payload: BudgetPeriodStatusPayload): Promise<void> {
  const companyId = requireCompany(payload.companyId)
  const status = payload.status.trim().toUpperCase()
  const reason = textOrNull(payload.reason)
  const response = await request({
    url: `${BASE_URL}/${idPath(payload.id)}/status`,
    method: 'post',
    headers: idempotentHeaders(),
    params: {
      companyId,
      status,
      reason: reason ?? undefined
    },
    data: {
      companyId,
      status,
      reason
    }
  })
  unwrapResponse<unknown>(response)
}
