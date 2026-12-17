import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  AllocationActionPayload,
  AllocationApplicationLinePayload,
  AllocationApplicationQuery,
  AllocationApplicationUpsertPayload,
  AllocationApplicationVO,
  AllocationConfirmPayload,
  AllocationReviewLineDecision,
  AllocationReviewPayload
} from '@/types/gad/resource/allocation-application'

/**
 * GAD-03 资源分配申请 API（`/gad/resource/allocation-application`）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /、PUT /{id}、POST /{id}/submit、POST /{id}/review、
 *   POST /{id}/confirm、POST /{id}/withdraw、POST /{id}/cancel；
 * - 所有写接口声明 Idempotency-Key（含提交、审批、确认、撤回、取消），每次请求生成新 UUID。
 */

const BASE_URL = '/gad/resource/allocation-application'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function trimText(value?: string | null): string | null {
  const text = (value ?? '').trim()
  return text === '' ? null : text
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，请先选择公司')
  }
  return value
}

function optionalCompany(companyId?: Id | null): string | undefined {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  return value === '' ? undefined : value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-resource-alloc-app-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function mapUpsertBody(data: AllocationApplicationUpsertPayload): Record<string, unknown> {
  const lines = (data.lines ?? []).map((item: AllocationApplicationLinePayload) => ({
    resourceId: trimText(item.resourceId),
    requestedQty: item.requestedQty,
    remark: trimText(item.remark)
  }))
  return {
    companyId: requireCompany(data.companyId),
    applicationType: trimText(data.applicationType),
    applicantDeptId: trimText(data.applicantDeptId),
    targetType: trimText(data.targetType),
    targetDeptId: trimText(data.targetDeptId),
    targetEmployeeId: trimText(data.targetEmployeeId),
    targetLocationId: trimText(data.targetLocationId),
    purpose: (data.purpose ?? '').trim(),
    expectedStartAt: trimText(data.expectedStartAt),
    expectedEndAt: trimText(data.expectedEndAt),
    remark: trimText(data.remark),
    lines
  }
}

function mapReviewBody(data: AllocationReviewPayload): Record<string, unknown> {
  const decisions =
    data.lineDecisions === undefined || data.lineDecisions === null
      ? undefined
      : data.lineDecisions.map((item: AllocationReviewLineDecision) => ({
          lineId: trimText(item.lineId),
          approvedQty: item.approvedQty ?? null
        }))
  return {
    reviewResult: data.reviewResult,
    reviewComment: trimText(data.reviewComment),
    lineDecisions: decisions
  }
}

function mapActionBody(data?: AllocationActionPayload | null): Record<string, unknown> {
  if (data === null || data === undefined) return {}
  const reason = trimText(data.changeReason)
  return reason === null ? {} : { changeReason: reason }
}

// ---------------------------------------------------------------- 查询

export async function listAllocationApplications(
  query: AllocationApplicationQuery
): Promise<PageResult<AllocationApplicationVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      applicationType: trimText(query.applicationType) ?? undefined,
      targetType: trimText(query.targetType) ?? undefined,
      status: trimText(query.status) ?? undefined,
      applicantId: trimText(query.applicantId) ?? undefined,
      keyword: trimText(query.keyword) ?? undefined
    }
  })
  return normalizePage<AllocationApplicationVO>(unwrapResponse<unknown>(response))
}

export async function getAllocationApplication(
  id: Id,
  companyId?: Id | null
): Promise<AllocationApplicationVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: optionalCompany(companyId) }
  })
  return unwrapResponse<AllocationApplicationVO>(response)
}

// ---------------------------------------------------------------- 维护

export async function createAllocationApplication(
  data: AllocationApplicationUpsertPayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: mapUpsertBody(data),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateAllocationApplication(
  id: Id,
  data: AllocationApplicationUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: mapUpsertBody(data),
    headers: idempotentHeaders()
  })
}

// ---------------------------------------------------------------- 流程动作

export async function submitAllocationApplication(id: Id, companyId?: Id | null): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/submit`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function reviewAllocationApplication(
  id: Id,
  data: AllocationReviewPayload,
  companyId?: Id | null
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/review`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: mapReviewBody(data),
    headers: idempotentHeaders()
  })
}

export async function confirmAllocationApplication(
  id: Id,
  data?: AllocationConfirmPayload | null,
  companyId?: Id | null
): Promise<void> {
  const body: Record<string, unknown> = {}
  if (data && data.targetDeptIds && data.targetDeptIds.length > 0) {
    body.targetDeptIds = data.targetDeptIds
      .map((item: string) => item.trim())
      .filter((item: string) => item !== '')
  }
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: body,
    headers: idempotentHeaders()
  })
}

export async function withdrawAllocationApplication(
  id: Id,
  data?: AllocationActionPayload | null,
  companyId?: Id | null
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/withdraw`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: mapActionBody(data),
    headers: idempotentHeaders()
  })
}

export async function cancelAllocationApplication(
  id: Id,
  data?: AllocationActionPayload | null,
  companyId?: Id | null
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: mapActionBody(data),
    headers: idempotentHeaders()
  })
}
