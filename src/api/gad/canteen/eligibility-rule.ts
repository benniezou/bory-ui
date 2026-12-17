import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  EligibilityRuleQuery,
  EligibilityRuleUpsertPayload,
  EligibilityRuleVO
} from '@/types/gad/canteen/eligibility-rule'

/**
 * GAD-07.9 员工就餐资格规则 API（`CanteenEligibilityRuleController`，基路径 `/gad/canteen/eligibility-rule`）。
 *
 * - 查询与详情按 companyId 隔离；
 * - 写接口均带 Idempotency-Key 请求头，状态变更的 companyId 为 query 参数；
 * - 规则编码创建后不可变，启用中的规则不允许修改。
 */

const BASE_URL = '/gad/canteen/eligibility-rule'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，资格规则必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-rule-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function nullableNumber(value?: number | null): number | null {
  return value === null || value === undefined || Number.isNaN(value) ? null : value
}

function buildBody(data: EligibilityRuleUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    ruleCode: trimOrNull(data.ruleCode),
    ruleName: trimOrNull(data.ruleName),
    employeeType: trimOrNull(data.employeeType),
    departmentId: queryId(data.departmentId) ?? null,
    mealPeriodId: queryId(data.mealPeriodId) ?? null,
    canteenId: queryId(data.canteenId) ?? null,
    dailyLimit: nullableNumber(data.dailyLimit),
    effectiveFrom: trimOrNull(data.effectiveFrom),
    effectiveTo: trimOrNull(data.effectiveTo),
    status: trimOrNull(data.status),
    remark: trimOrNull(data.remark),
    changeReason: trimOrNull(data.changeReason)
  }
}

export async function listEligibilityRules(
  query: EligibilityRuleQuery
): Promise<PageResult<EligibilityRuleVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      status: query.status?.trim() || undefined,
      canteenId: queryId(query.canteenId),
      mealPeriodId: queryId(query.mealPeriodId),
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<EligibilityRuleVO>(unwrapResponse<unknown>(response))
}

export async function getEligibilityRule(id: Id, companyId: Id): Promise<EligibilityRuleVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<EligibilityRuleVO>(response)
}

export async function createEligibilityRule(
  data: EligibilityRuleUpsertPayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildBody(data),
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | number>(response))
}

export async function updateEligibilityRule(
  id: Id,
  data: EligibilityRuleUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildBody(data),
    headers: idempotentHeaders()
  })
}

export async function changeEligibilityRuleStatus(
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
