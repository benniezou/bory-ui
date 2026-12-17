import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type {
  ContractQuery,
  ContractUpsertPayload,
  ContractVersionVO,
  ContractVO
} from '@/types/gad/base/contract'
import type { PageResult } from '@/types/gad/common/api'

/**
 * GAD-01.04 行政合同档案 API（`GadContractController`，基路径 `/gad/base/contract`）。
 *
 * - companyId 一律显式传，按公司隔离查询与详情；
 * - 所有写接口带 Idempotency-Key 请求头，每次调用生成新键；
 * - 动作接口的 companyId 为 query 参数，审核意见/驳回原因/终止原因/关闭原因走 body；
 * - Snowflake ID 全程 string，路径参数做 URL 编码。
 */

const BASE_URL = '/gad/base/contract'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，行政合同必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-bct-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function toId(value: Id | null | undefined): string {
  return value === null || value === undefined ? '' : String(value)
}

// ---------------------------------------------------------------- 查询

export async function listContracts(query: ContractQuery): Promise<PageResult<ContractVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      status: query.status || undefined,
      contractType: query.contractType?.trim() || undefined,
      providerId: query.providerId?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<ContractVO>(unwrapResponse<unknown>(response))
}

export async function getContract(id: Id, companyId: Id): Promise<ContractVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ContractVO>(response)
}

export async function listContractVersions(
  id: Id,
  companyId: Id
): Promise<ContractVersionVO[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/versions`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return normalizeRows<ContractVersionVO>(unwrapResponse<unknown>(response))
}

export async function listExpiringContracts(
  companyId: Id,
  days = 30
): Promise<ContractVO[]> {
  const response = await request({
    url: `${BASE_URL}/expiring`,
    method: 'get',
    params: { companyId: requireCompany(companyId), days }
  })
  return normalizeRows<ContractVO>(unwrapResponse<unknown>(response))
}

// ---------------------------------------------------------------- 写入

export async function createContract(data: ContractUpsertPayload): Promise<string> {
  const companyId = requireCompany(data.companyId)
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId },
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | number>(response))
}

export async function updateContract(
  id: Id,
  data: ContractUpsertPayload
): Promise<void> {
  const companyId = requireCompany(data.companyId)
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: { ...data, id: undefined, companyId },
    headers: idempotentHeaders()
  })
}

// ---------------------------------------------------------------- 状态动作

export async function submitContract(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/submit`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function approveContract(
  id: Id,
  companyId: Id,
  comment?: string
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/approve`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: comment && comment.trim() !== '' ? { comment: comment.trim() } : undefined,
    headers: idempotentHeaders()
  })
}

export async function rejectContract(
  id: Id,
  companyId: Id,
  reason: string
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/reject`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { reason: reason.trim() },
    headers: idempotentHeaders()
  })
}

export async function terminateContract(
  id: Id,
  companyId: Id,
  reason: string
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/terminate`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { reason: reason.trim() },
    headers: idempotentHeaders()
  })
}

export async function closeContract(
  id: Id,
  companyId: Id,
  reason?: string
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/close`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: reason && reason.trim() !== '' ? { reason: reason.trim() } : undefined,
    headers: idempotentHeaders()
  })
}
