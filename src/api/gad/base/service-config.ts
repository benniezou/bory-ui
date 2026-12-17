import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type {
  ServiceConfigHistoryVO,
  ServiceConfigQuery,
  ServiceConfigUpsertPayload,
  ServiceConfigVO
} from '@/types/gad/base/service-config'
import type { PageResult } from '@/types/gad/common/api'

/**
 * GAD-01.09 行政服务配置 API（`GadServiceConfigController`，基路径 `/gad/base/service-config`）。
 *
 * - 按公司维护 `(config_group, config_key)` 唯一配置；
 * - 写接口均要求 Idempotency-Key，每次调用生成新键；
 * - 启用/停用只切 isEnabled，不改配置值；修改接口递增版本并写变更历史；
 * - 取值接口只返回已启用配置的当前值。
 */

const BASE_URL = '/gad/base/service-config'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，服务配置必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-bcfg-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function toId(value: Id | null | undefined): string {
  return value === null || value === undefined ? '' : String(value)
}

// ---------------------------------------------------------------- 查询

export async function listServiceConfigs(
  query: ServiceConfigQuery
): Promise<PageResult<ServiceConfigVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      configGroup: query.configGroup?.trim() || undefined,
      configKey: query.configKey?.trim() || undefined,
      isEnabled: query.isEnabled === undefined ? undefined : query.isEnabled
    }
  })
  return normalizePage<ServiceConfigVO>(unwrapResponse<unknown>(response))
}

export async function getServiceConfig(id: Id, companyId: Id): Promise<ServiceConfigVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ServiceConfigVO>(response)
}

export async function listServiceConfigHistory(
  id: Id,
  companyId: Id
): Promise<ServiceConfigHistoryVO[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/history`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return normalizeRows<ServiceConfigHistoryVO>(unwrapResponse<unknown>(response))
}

export async function resolveServiceConfigValue(
  companyId: Id,
  configGroup: string,
  configKey: string
): Promise<string> {
  const response = await request({
    url: `${BASE_URL}/value`,
    method: 'get',
    params: {
      companyId: requireCompany(companyId),
      configGroup: configGroup.trim(),
      configKey: configKey.trim()
    }
  })
  const value = unwrapResponse<string | null | undefined>(response)
  return value === null || value === undefined ? '' : String(value)
}

// ---------------------------------------------------------------- 写入

export async function createServiceConfig(
  data: ServiceConfigUpsertPayload
): Promise<string> {
  const companyId = requireCompany(data.companyId)
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId },
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | number>(response))
}

export async function updateServiceConfig(
  id: Id,
  data: ServiceConfigUpsertPayload
): Promise<void> {
  const companyId = requireCompany(data.companyId)
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: { ...data, id: undefined, companyId },
    headers: idempotentHeaders()
  })
}

export async function enableServiceConfig(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/enable`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function disableServiceConfig(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/disable`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}
