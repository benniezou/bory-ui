import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  ResourceLoanLinePayload,
  ResourceLoanQuery,
  ResourceLoanReturnLinePayload,
  ResourceLoanUpsertPayload,
  ResourceLoanVO
} from '@/types/gad/resource/loan'
import type { PageResult } from '@/types/gad/common/api'

const BASE_URL = '/gad/resource/loan'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，资源借用必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-res-loan-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function toId(value: Id | null | undefined): string {
  return value === null || value === undefined ? '' : String(value)
}

function trimOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function idOrNull(value?: Id | null): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text === '' ? null : text
}

function numOrNull(value?: number | null): number | null {
  return value === null || value === undefined || Number.isNaN(value) ? null : value
}

function dateTimeOrNull(value?: string | null): string | null {
  const text = trimOrNull(value)
  if (text === null) return null
  return text.replace('T', ' ').replace(/(\+|Z).*$/, '').slice(0, 19)
}

function buildLineBody(line: ResourceLoanLinePayload): Record<string, unknown> {
  return {
    resourceId: idOrNull(line.resourceId),
    allocationId: idOrNull(line.allocationId),
    loanQty: numOrNull(line.loanQty),
    conditionBefore: trimOrNull(line.conditionBefore)
  }
}

function buildUpsertBody(data: ResourceLoanUpsertPayload): Record<string, unknown> {
  const body: Record<string, unknown> = {
    companyId: requireCompany(data.companyId),
    borrowerDeptId: idOrNull(data.borrowerDeptId),
    loanPurpose: data.loanPurpose.trim(),
    expectedReturnAt: dateTimeOrNull(data.expectedReturnAt),
    remark: trimOrNull(data.remark),
    ruleVersion: numOrNull(data.ruleVersion)
  }
  if (data.lines !== undefined) {
    body.lines = data.lines.map(buildLineBody)
  }
  return body
}

function buildReturnLineBody(line: ResourceLoanReturnLinePayload): Record<string, unknown> {
  return {
    lineId: idOrNull(line.lineId),
    returnQty: numOrNull(line.returnQty),
    conditionAfter: trimOrNull(line.conditionAfter)
  }
}

export async function listLoans(query: ResourceLoanQuery): Promise<PageResult<ResourceLoanVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      borrowerId: idOrNull(query.borrowerId) ?? undefined,
      status: query.status || undefined,
      keyword: trimOrNull(query.keyword) ?? undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<ResourceLoanVO>(unwrapResponse<unknown>(response))
}

export async function getLoan(id: Id, companyId: Id): Promise<ResourceLoanVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ResourceLoanVO>(response)
}

export async function createLoan(data: ResourceLoanUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(data),
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | null>(response))
}

export async function updateLoan(id: Id, data: ResourceLoanUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(data),
    headers: idempotentHeaders()
  })
}

export async function submitLoan(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/submit`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function confirmLoan(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function rejectLoan(id: Id, companyId: Id, reason: string): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/reject`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { reason: reason.trim() },
    headers: idempotentHeaders()
  })
}

export async function returnLoan(
  id: Id,
  companyId: Id,
  lines: ResourceLoanReturnLinePayload[]
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/return`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { lines: lines.map(buildReturnLineBody) },
    headers: idempotentHeaders()
  })
}

export async function overdueLoan(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/overdue`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function cancelLoan(id: Id, companyId: Id, reason?: string): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { reason: trimOrNull(reason) },
    headers: idempotentHeaders()
  })
}
