import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  EligibilityConfirmPayload,
  EmployeeEligibilityQuery,
  EmployeeEligibilityUpsertPayload,
  EmployeeEligibilityVO
} from '@/types/gad/canteen/employee-eligibility'

/**
 * GAD-07.10 员工就餐资格 API（`CanteenEmployeeEligibilityController`，基路径 `/gad/canteen/employee-eligibility`）。
 *
 * - 查询与详情按 companyId 隔离；
 * - 写接口与确认/状态动作均带 Idempotency-Key 请求头，动作 companyId 为 query；
 * - 新建固定 PENDING，仅待确认记录可修改；确认人不得为录入人；非手工来源须带来源业务标识。
 */

const BASE_URL = '/gad/canteen/employee-eligibility'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，员工就餐资格必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-eligibility-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function toId(value: Id | number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value)
}

function trimOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const trimmed = String(value).trim()
  return trimmed === '' ? null : trimmed
}

function queryId(value?: Id | null): string | undefined {
  const trimmed = value === null || value === undefined ? '' : String(value).trim()
  return trimmed === '' ? undefined : trimmed
}

function buildBody(data: EmployeeEligibilityUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    employeeId: queryId(data.employeeId) ?? null,
    employeeName: trimOrNull(data.employeeName),
    departmentId: queryId(data.departmentId) ?? null,
    departmentName: trimOrNull(data.departmentName),
    eligibilityRuleId: queryId(data.eligibilityRuleId) ?? null,
    canteenId: queryId(data.canteenId) ?? null,
    mealPeriodId: queryId(data.mealPeriodId) ?? null,
    validFrom: trimOrNull(data.validFrom),
    validTo: trimOrNull(data.validTo),
    eligibilityStatus: trimOrNull(data.eligibilityStatus),
    sourceType: trimOrNull(data.sourceType),
    sourceReference: trimOrNull(data.sourceReference),
    changeReason: trimOrNull(data.changeReason)
  }
}

function buildConfirmBody(payload?: EligibilityConfirmPayload): { reason: string } | undefined {
  const reason = trimOrNull(payload?.reason)
  return reason === null ? undefined : { reason }
}

export async function listEmployeeEligibilities(
  query: EmployeeEligibilityQuery
): Promise<PageResult<EmployeeEligibilityVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      employeeId: queryId(query.employeeId),
      canteenId: queryId(query.canteenId),
      mealPeriodId: queryId(query.mealPeriodId),
      eligibilityStatus: query.eligibilityStatus?.trim() || undefined,
      sourceType: query.sourceType?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<EmployeeEligibilityVO>(unwrapResponse<unknown>(response))
}

export async function getEmployeeEligibility(id: Id, companyId: Id): Promise<EmployeeEligibilityVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<EmployeeEligibilityVO>(response)
}

export async function createEmployeeEligibility(
  data: EmployeeEligibilityUpsertPayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildBody(data),
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | number>(response))
}

export async function updateEmployeeEligibility(
  id: Id,
  data: EmployeeEligibilityUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildBody(data),
    headers: idempotentHeaders()
  })
}

export async function confirmEmployeeEligibility(
  id: Id,
  companyId: Id,
  payload?: EligibilityConfirmPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: buildConfirmBody(payload),
    headers: idempotentHeaders()
  })
}

export async function changeEmployeeEligibilityStatus(
  id: Id,
  companyId: Id,
  targetStatus: string,
  reason?: string
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/status`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { targetStatus, reason: trimOrNull(reason) ?? undefined },
    headers: idempotentHeaders()
  })
}
