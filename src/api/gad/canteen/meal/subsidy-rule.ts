import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  CanteenSubsidyRuleQuery,
  CanteenSubsidyRuleStatusPayload,
  CanteenSubsidyRuleUpsertPayload,
  CanteenSubsidyRuleVO
} from '@/types/gad/canteen/meal/subsidy-rule'
import type { PageResult } from '@/types/gad/common/api'

/**
 * GAD-07 员工餐饮补贴标准 API（后端 `CanteenSubsidyRuleController`，基路径 `/gad/canteen/subsidy-rule`）。
 */

const BASE_URL = '/gad/canteen/subsidy-rule'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，补贴标准必须按公司隔离操作')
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
  return `gad-csub-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listCanteenSubsidyRules(
  query: CanteenSubsidyRuleQuery
): Promise<PageResult<CanteenSubsidyRuleVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      employeeType: query.employeeType?.trim() || undefined,
      departmentId: query.departmentId?.trim() || undefined,
      mealPeriodId: query.mealPeriodId?.trim() || undefined,
      subsidyMethod: query.subsidyMethod || undefined,
      status: query.status || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<CanteenSubsidyRuleVO>(unwrapResponse<unknown>(response))
}

export async function getCanteenSubsidyRule(id: Id, companyId: Id): Promise<CanteenSubsidyRuleVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<CanteenSubsidyRuleVO>(response)
}

// ---------------------------------------------------------------- 写入

function buildBody(data: CanteenSubsidyRuleUpsertPayload, isCreate: boolean): Record<string, unknown> {
  const body: Record<string, unknown> = {
    companyId: requireCompany(data.companyId),
    subsidyCode: data.subsidyCode.trim(),
    subsidyName: data.subsidyName.trim(),
    employeeType: trimOrNull(data.employeeType),
    departmentId: idOrNull(data.departmentId),
    mealPeriodId: idOrNull(data.mealPeriodId),
    subsidyMethod: data.subsidyMethod,
    subsidyAmount: data.subsidyAmount === undefined || data.subsidyAmount === '' ? null : data.subsidyAmount,
    subsidyRate: data.subsidyRate === undefined || data.subsidyRate === '' ? null : data.subsidyRate,
    maxSubsidyAmount:
      data.maxSubsidyAmount === undefined || data.maxSubsidyAmount === '' ? null : data.maxSubsidyAmount,
    currencyCode: data.currencyCode.trim(),
    effectiveFrom: data.effectiveFrom,
    effectiveTo: trimOrNull(data.effectiveTo),
    changeReason: trimOrNull(data.changeReason)
  }
  if (isCreate && data.status) {
    body.status = data.status
  }
  return body
}

export async function createCanteenSubsidyRule(data: CanteenSubsidyRuleUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildBody(data, true),
    headers: idempotentHeaders()
  })
  const id = unwrapResponse<Id | number | null>(response)
  return id === null || id === undefined ? '' : String(id)
}

export async function updateCanteenSubsidyRule(
  id: Id,
  data: CanteenSubsidyRuleUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildBody(data, false),
    headers: idempotentHeaders()
  })
}

export async function changeCanteenSubsidyRuleStatus(
  id: Id,
  data: CanteenSubsidyRuleStatusPayload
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
