import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  AllocationLineItemPayload,
  AllocationLineQuery,
  AllocationLineReplacePayload,
  AllocationLineUpsertPayload,
  AllocationLineVO
} from '@/types/gad/expense/allocation-line'
import type { PageResult } from '@/types/gad/common/api'

/**
 * GAD-10 费用分摊明细 API（`ExpenseAllocationLineController`，基路径 `/gad/expense/allocation-line`）。
 *
 * - 列表接口必须提供所属分摊单 allocationId；仅草稿(DRAFT)分摊单允许增改删/整体替换；
 * - 修改时行号与所属分摊单不可变更；整体替换自动按 1..n 重排行号并返回行数；
 * - 所有写接口（含 DELETE）均携带生成的 Idempotency-Key。
 */

const BASE_URL = '/gad/expense/allocation-line'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，无法访问费用分摊明细接口')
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

function optionalPositiveInt(value?: number | null): number | null {
  if (value === null || value === undefined) return null
  const num = Number(value)
  if (!Number.isFinite(num)) return null
  return Math.trunc(num)
}

function newIdempotencyKey(): string {
  const cryptoObj = globalThis.crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-eall-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listAllocationLines(
  query: AllocationLineQuery
): Promise<PageResult<AllocationLineVO>> {
  const companyId = requireCompany(query.companyId)
  const allocationId = requireId(query.allocationId, '分摊单ID')
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      allocationId,
      targetCompanyId: optionalId(query.targetCompanyId),
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<AllocationLineVO>(unwrapResponse<unknown>(response))
}

export async function getAllocationLine(id: Id, companyId: Id): Promise<AllocationLineVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<AllocationLineVO>(response)
}

// ---------------------------------------------------------------- 维护

function buildLineBody(item: AllocationLineItemPayload): Record<string, unknown> {
  return {
    lineNo: optionalPositiveInt(item.lineNo),
    targetCompanyId: requireId(item.targetCompanyId, '承担公司ID'),
    targetDepartmentId: nullableId(item.targetDepartmentId),
    targetCostCenter: textOrNull(item.targetCostCenter),
    targetProjectCode: textOrNull(item.targetProjectCode),
    allocationRatio: optionalNumber(item.allocationRatio),
    allocationBasisValue: optionalNumber(item.allocationBasisValue),
    allocatedAmount: optionalNumber(item.allocatedAmount),
    currencyCode: (item.currencyCode ?? '').trim().toUpperCase(),
    lineRemark: textOrNull(item.lineRemark),
    reason: textOrNull(item.reason)
  }
}

export async function addAllocationLine(data: AllocationLineUpsertPayload): Promise<string> {
  const companyId = requireCompany(data.companyId)
  const allocationId = requireId(data.allocationId, '分摊单ID')
  const response = await request({
    url: BASE_URL,
    method: 'post',
    headers: idempotentHeaders(),
    data: {
      companyId,
      allocationId,
      ...buildLineBody(data)
    }
  })
  return unwrapResponse<string>(response)
}

export async function updateAllocationLine(
  id: Id,
  data: AllocationLineUpsertPayload
): Promise<void> {
  const companyId = requireCompany(data.companyId)
  const allocationId = requireId(data.allocationId, '分摊单ID')
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    headers: idempotentHeaders(),
    data: {
      companyId,
      allocationId,
      ...buildLineBody(data)
    }
  })
  unwrapResponse<unknown>(response)
}

export async function deleteAllocationLine(id: Id, companyId: Id): Promise<void> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'delete',
    headers: idempotentHeaders(),
    params: { companyId: requireCompany(companyId) }
  })
  unwrapResponse<unknown>(response)
}

export async function replaceAllocationLines(
  data: AllocationLineReplacePayload
): Promise<number> {
  const companyId = requireCompany(data.companyId)
  const allocationId = requireId(data.allocationId, '分摊单ID')
  const items = data.items.map((item: AllocationLineItemPayload) => buildLineBody(item))
  const response = await request({
    url: `${BASE_URL}/replace`,
    method: 'post',
    headers: idempotentHeaders(),
    data: {
      companyId,
      allocationId,
      items,
      reason: textOrNull(data.reason)
    }
  })
  return unwrapResponse<number>(response)
}
