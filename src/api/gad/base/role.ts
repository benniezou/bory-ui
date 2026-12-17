import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  RoleCreatePayload,
  RoleDataScopePayload,
  RoleDetailVO,
  RolePermissionAssignPayload,
  RoleQuery,
  RoleUpdatePayload,
  RoleVO
} from '@/types/gad/base/role'
import type { PageResult } from '@/types/gad/common/api'

/**
 * GAD-01.10 行政角色权限 API（`GadRoleController`，基路径 `/gad/base/role`）。
 *
 * - 角色为全局定义（gad_role 无 company_id），列表/详情不需要 companyId；
 * - 写接口 companyId 用于审计与幂等归属：新增/修改走 body，启停/权限/数据范围走 query；
 * - 写接口均带新鲜 Idempotency-Key；
 * - 权限配置为整单全量替换，返回本次写入的权限行数；数据范围按 (roleId, domainCode) upsert。
 */

const BASE_URL = '/gad/base/role'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，角色写操作必须携带公司ID用于审计与幂等归属')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-brole-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function toId(value: Id | null | undefined): string {
  return value === null || value === undefined ? '' : String(value)
}

// ---------------------------------------------------------------- 查询

export async function listRoles(query: RoleQuery): Promise<PageResult<RoleVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      roleCode: query.roleCode?.trim() || undefined,
      roleName: query.roleName?.trim() || undefined,
      roleCategory: query.roleCategory?.trim() || undefined,
      sourceType: query.sourceType?.trim() || undefined,
      status: query.status?.trim() || undefined
    }
  })
  return normalizePage<RoleVO>(unwrapResponse<unknown>(response))
}

export async function getRole(id: Id): Promise<RoleDetailVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get'
  })
  return unwrapResponse<RoleDetailVO>(response)
}

// ---------------------------------------------------------------- 写入

export async function createRole(data: RoleCreatePayload): Promise<string> {
  const companyId = requireCompany(data.companyId)
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId },
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | number>(response))
}

export async function updateRole(id: Id, data: RoleUpdatePayload): Promise<void> {
  const companyId = requireCompany(data.companyId)
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: { ...data, companyId },
    headers: idempotentHeaders()
  })
}

export async function enableRole(id: Id, companyId: Id, reason?: string): Promise<void> {
  const text = reason?.trim() ?? ''
  await request({
    url: `${BASE_URL}/${idPath(id)}/enable`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: text === '' ? undefined : { reason: text },
    headers: idempotentHeaders()
  })
}

export async function disableRole(id: Id, companyId: Id, reason?: string): Promise<void> {
  const text = reason?.trim() ?? ''
  await request({
    url: `${BASE_URL}/${idPath(id)}/disable`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: text === '' ? undefined : { reason: text },
    headers: idempotentHeaders()
  })
}

export async function assignRolePermissions(
  id: Id,
  companyId: Id,
  payload: RolePermissionAssignPayload
): Promise<number> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/permissions`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: {
      items: payload.items.map((item) => ({
        domainCode: item.domainCode.trim(),
        functionCode: item.functionCode.trim(),
        actionCode: item.actionCode.trim(),
        permissionCode: item.permissionCode.trim(),
        permissionName: item.permissionName?.trim() || null
      }))
    },
    headers: idempotentHeaders()
  })
  const count = unwrapResponse<number | string | null | undefined>(response)
  const parsed = Number(count)
  return Number.isFinite(parsed) ? parsed : 0
}

export async function setRoleDataScope(
  id: Id,
  companyId: Id,
  payload: RoleDataScopePayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/data-scopes`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: {
      domainCode: payload.domainCode.trim(),
      scopeLevel: payload.scopeLevel,
      scopeMode: payload.scopeMode,
      scopeConfig: payload.scopeConfig?.trim() || null
    },
    headers: idempotentHeaders()
  })
}
