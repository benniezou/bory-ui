import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ReportPermissionGrantPayload,
  ReportPermissionQuery,
  ReportPermissionRevokePayload,
  ReportPermissionVO
} from '@/types/gad/report/governance-permission'

/**
 * GAD-11 报表访问授权 API（`/gad/report/permission`）。
 *
 * - 列表 `GET /list`、详情 `GET /{id}?companyId=`；
 * - 授予 `POST`（同维度已生效授权重复授予会被拒绝；已停用授权再次授予会复用并刷新）；
 * - 撤销 `POST /{id}/revoke`（仅 ACTIVE 可撤销，`reason` 缺省由服务端补默认文案）；
 * - 写接口均生成新的 `Idempotency-Key`；时间字段在 JSON 体中按 `yyyy-MM-dd HH:mm:ss` 传递。
 */

const BASE_URL = '/gad/report/permission'

function idPath(id: string | number): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: string | number | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司ID，报表访问授权必须按公司上下文操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-rpt-perm-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function trimOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function idOrNull(value?: string | number | null): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text === '' ? null : text
}

export async function listReportPermissions(
  query: ReportPermissionQuery
): Promise<PageResult<ReportPermissionVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      reportId: query.reportId?.trim() || undefined,
      principalType: query.principalType || undefined,
      principalId: query.principalId?.trim() || undefined,
      permissionType: query.permissionType || undefined,
      permissionStatus: query.permissionStatus || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<ReportPermissionVO>(unwrapResponse<unknown>(response))
}

export async function getReportPermission(
  id: string | number,
  companyId: string | number
): Promise<ReportPermissionVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ReportPermissionVO>(response)
}

export async function grantReportPermission(
  payload: ReportPermissionGrantPayload
): Promise<string> {
  const companyId = requireCompany(payload.companyId)
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      companyId,
      reportId: idOrNull(payload.reportId),
      principalType: payload.principalType,
      principalId: idOrNull(payload.principalId),
      permissionType: payload.permissionType,
      dataScopeType: payload.dataScopeType || 'INHERIT',
      effectiveFrom: trimOrNull(payload.effectiveFrom),
      effectiveTo: trimOrNull(payload.effectiveTo),
      reason: trimOrNull(payload.reason)
    },
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function revokeReportPermission(
  id: string | number,
  payload: ReportPermissionRevokePayload
): Promise<void> {
  const companyId = requireCompany(payload.companyId)
  await request({
    url: `${BASE_URL}/${idPath(id)}/revoke`,
    method: 'post',
    params: { companyId },
    data: {
      companyId,
      reason: trimOrNull(payload.reason)
    },
    headers: idempotentHeaders()
  })
}
