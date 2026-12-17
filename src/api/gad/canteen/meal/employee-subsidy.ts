import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  CanteenEmployeeSubsidyConfirmPayload,
  CanteenEmployeeSubsidyQuery,
  CanteenEmployeeSubsidyStatusPayload,
  CanteenEmployeeSubsidyUpsertPayload,
  CanteenEmployeeSubsidyVO
} from '@/types/gad/canteen/meal/employee-subsidy'
import type { PageResult } from '@/types/gad/common/api'

/**
 * GAD-07 员工餐饮补贴资格 API（后端 `CanteenEmployeeSubsidyController`，基路径 `/gad/canteen/employee-subsidy`）。
 */

const BASE_URL = '/gad/canteen/employee-subsidy'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，员工补贴资格必须按公司隔离操作')
  }
  return value
}

function trimOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function idOrNull(value?: Id | null): string | null {
  return trimOrNull(value === null || value === undefined ? null : String(value))
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-cesub-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listCanteenEmployeeSubsidies(
  query: CanteenEmployeeSubsidyQuery
): Promise<PageResult<CanteenEmployeeSubsidyVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      employeeId: query.employeeId?.trim() || undefined,
      subsidyRuleId: query.subsidyRuleId?.trim() || undefined,
      subsidyStatus: query.subsidyStatus || undefined,
      sourceType: query.sourceType || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<CanteenEmployeeSubsidyVO>(unwrapResponse<unknown>(response))
}

export async function getCanteenEmployeeSubsidy(
  id: Id,
  companyId: Id
): Promise<CanteenEmployeeSubsidyVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<CanteenEmployeeSubsidyVO>(response)
}

// ---------------------------------------------------------------- 写入

export async function createCanteenEmployeeSubsidy(
  data: CanteenEmployeeSubsidyUpsertPayload
): Promise<string> {
  const body: Record<string, unknown> = {
    companyId: requireCompany(data.companyId),
    employeeId: idOrNull(data.employeeId),
    employeeName: data.employeeName.trim(),
    subsidyRuleId: idOrNull(data.subsidyRuleId),
    validFrom: data.validFrom,
    validTo: trimOrNull(data.validTo),
    subsidyStatus: data.subsidyStatus ?? null,
    sourceType: data.sourceType ?? null,
    confirmedBy: idOrNull(data.confirmedBy),
    changeReason: trimOrNull(data.changeReason)
  }
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: body,
    headers: idempotentHeaders()
  })
  const id = unwrapResponse<Id | number | null>(response)
  return id === null || id === undefined ? '' : String(id)
}

export async function updateCanteenEmployeeSubsidy(
  id: Id,
  data: CanteenEmployeeSubsidyUpsertPayload
): Promise<void> {
  const body: Record<string, unknown> = {
    companyId: requireCompany(data.companyId),
    employeeId: idOrNull(data.employeeId),
    employeeName: data.employeeName.trim(),
    subsidyRuleId: idOrNull(data.subsidyRuleId),
    validFrom: data.validFrom,
    validTo: trimOrNull(data.validTo),
    sourceType: data.sourceType ?? null,
    changeReason: trimOrNull(data.changeReason)
  }
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: body,
    headers: idempotentHeaders()
  })
}

export async function confirmCanteenEmployeeSubsidy(
  id: Id,
  data: CanteenEmployeeSubsidyConfirmPayload
): Promise<void> {
  const companyId = requireCompany(data.companyId)
  const reason = trimOrNull(data.reason)
  const changeReason = trimOrNull(data.changeReason)
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    params: { companyId },
    data: {
      reason: reason ?? undefined,
      changeReason: changeReason ?? undefined
    },
    headers: idempotentHeaders()
  })
}

export async function changeCanteenEmployeeSubsidyStatus(
  id: Id,
  data: CanteenEmployeeSubsidyStatusPayload
): Promise<void> {
  const companyId = requireCompany(data.companyId)
  const reason = trimOrNull(data.reason)
  const changeReason = trimOrNull(data.changeReason)
  await request({
    url: `${BASE_URL}/${idPath(id)}/status`,
    method: 'post',
    params: {
      companyId,
      targetStatus: data.targetStatus,
      reason: reason ?? undefined
    },
    data: {
      targetStatus: data.targetStatus,
      reason: reason ?? undefined,
      changeReason: changeReason ?? undefined
    },
    headers: idempotentHeaders()
  })
}
