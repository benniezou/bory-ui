import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  AllocationActionPayload,
  AllocationQuery,
  AllocationUpsertPayload,
  AllocationValidateVO,
  AllocationVO
} from '@/types/gad/expense/allocation'
import type { PageResult } from '@/types/gad/common/api'

/**
 * GAD-10 费用分摊单 API（`ExpenseAllocationController`，基路径 `/gad/expense/allocation`）。
 *
 * - 分摊单号由系统发号（GAD-EAL），请求体不携带 allocationNo；
 * - 状态机：DRAFT→CONFIRMED/CANCELLED；CONFIRMED→CANCELLED；仅 DRAFT 可编辑/重算；
 * - 校验 validate 为只读 POST，控制器未声明 Idempotency-Key；其余写接口均携带 Idempotency-Key；
 * - 重算 recalc 返回更新后的分摊单 VO。
 */

const BASE_URL = '/gad/expense/allocation'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，无法访问费用分摊单接口')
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

function optionalId(value?: Id | null): string | undefined {
  if (value === null || value === undefined) return undefined
  const text = String(value).trim()
  return text === '' ? undefined : text
}

function nullableId(value?: Id | null): string | null {
  const text = optionalId(value)
  return text === undefined ? null : text
}

function textOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function optionalNumber(value?: number | null): number | null {
  if (value === null || value === undefined) return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

function dateParam(value?: string | null): string | undefined {
  if (value === null || value === undefined) return undefined
  const text = value.trim().slice(0, 10)
  return text === '' ? undefined : text
}

function nullableDate(value?: string | null): string | null {
  const text = dateParam(value)
  return text === undefined ? null : text
}

function newIdempotencyKey(): string {
  const cryptoObj = globalThis.crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-eal-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listAllocations(
  query: AllocationQuery
): Promise<PageResult<AllocationVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      keyword: query.keyword?.trim() || undefined,
      allocationStatus: query.allocationStatus?.trim() || undefined,
      sourceExpenseId: optionalId(query.sourceExpenseId),
      ruleId: optionalId(query.ruleId),
      allocationDateFrom: dateParam(query.allocationDateFrom),
      allocationDateTo: dateParam(query.allocationDateTo)
    }
  })
  return normalizePage<AllocationVO>(unwrapResponse<unknown>(response))
}

export async function getAllocation(id: Id, companyId: Id): Promise<AllocationVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<AllocationVO>(response)
}

// ---------------------------------------------------------------- 维护

function buildUpsertBody(data: AllocationUpsertPayload): Record<string, unknown> {
  const companyId = requireCompany(data.companyId)
  return {
    companyId,
    sourceExpenseId: requireId(data.sourceExpenseId, '来源费用单ID'),
    ruleId: nullableId(data.ruleId),
    allocationDate: nullableDate(data.allocationDate),
    currencyCode: (data.currencyCode ?? '').trim().toUpperCase(),
    totalAmount: optionalNumber(data.totalAmount),
    allocationRemark: textOrNull(data.allocationRemark),
    reason: textOrNull(data.reason)
  }
}

export async function createAllocation(data: AllocationUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    headers: idempotentHeaders(),
    data: buildUpsertBody(data)
  })
  return unwrapResponse<string>(response)
}

export async function updateAllocation(id: Id, data: AllocationUpsertPayload): Promise<void> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    headers: idempotentHeaders(),
    data: buildUpsertBody(data)
  })
  unwrapResponse<unknown>(response)
}

// ---------------------------------------------------------------- 校验（只读，无 Idempotency-Key）

export async function validateAllocation(id: Id, companyId: Id): Promise<AllocationValidateVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/validate`,
    method: 'post',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<AllocationValidateVO>(response)
}

// ---------------------------------------------------------------- 动作（重算/确认/取消）

export async function recalcAllocation(payload: AllocationActionPayload): Promise<AllocationVO> {
  const companyId = requireCompany(payload.companyId)
  const reason = textOrNull(payload.reason)
  const response = await request({
    url: `${BASE_URL}/${idPath(payload.id)}/recalc`,
    method: 'post',
    headers: idempotentHeaders(),
    params: {
      companyId,
      reason: reason ?? undefined
    },
    data: {
      companyId,
      reason
    }
  })
  return unwrapResponse<AllocationVO>(response)
}

export async function confirmAllocation(payload: AllocationActionPayload): Promise<void> {
  const companyId = requireCompany(payload.companyId)
  const reason = textOrNull(payload.reason)
  const response = await request({
    url: `${BASE_URL}/${idPath(payload.id)}/confirm`,
    method: 'post',
    headers: idempotentHeaders(),
    params: {
      companyId,
      reason: reason ?? undefined
    },
    data: {
      companyId,
      reason
    }
  })
  unwrapResponse<unknown>(response)
}

export async function cancelAllocation(payload: AllocationActionPayload): Promise<void> {
  const companyId = requireCompany(payload.companyId)
  const reason = textOrNull(payload.reason)
  const response = await request({
    url: `${BASE_URL}/${idPath(payload.id)}/cancel`,
    method: 'post',
    headers: idempotentHeaders(),
    params: {
      companyId,
      reason: reason ?? undefined
    },
    data: {
      companyId,
      reason
    }
  })
  unwrapResponse<unknown>(response)
}
