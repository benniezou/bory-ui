import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ReportQueryProfileActionPayload,
  ReportQueryProfileQuery,
  ReportQueryProfileUpsertPayload,
  ReportQueryProfileVO
} from '@/types/gad/report/run-query-profile'

/** GAD-11 用户报表查询方案 API（`/gad/report/query-profile`），写接口强制携带 Idempotency-Key。 */

const BASE_URL = '/gad/report/query-profile'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，报表查询方案必须按公司隔离')
  }
  return value
}

function trimToNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-report-query-profile-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function upsertBody(data: ReportQueryProfileUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    reportId: data.reportId.trim(),
    profileCode: data.profileCode.trim(),
    profileName: data.profileName.trim(),
    isDefault: data.isDefault,
    filterConfig: trimToNull(data.filterConfig),
    columnConfig: trimToNull(data.columnConfig),
    sortConfig: trimToNull(data.sortConfig),
    groupConfig: trimToNull(data.groupConfig),
    chartConfig: trimToNull(data.chartConfig),
    visibility: data.visibility,
    reason: trimToNull(data.reason)
  }
}

export async function listReportQueryProfiles(
  query: ReportQueryProfileQuery
): Promise<PageResult<ReportQueryProfileVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      userId: trimToNull(query.userId) ?? undefined,
      reportId: trimToNull(query.reportId) ?? undefined,
      profileStatus: trimToNull(query.profileStatus) ?? undefined,
      visibility: trimToNull(query.visibility) ?? undefined,
      keyword: trimToNull(query.keyword) ?? undefined
    }
  })
  return normalizePage<ReportQueryProfileVO>(unwrapResponse<unknown>(response))
}

export async function getReportQueryProfile(id: Id, companyId: Id): Promise<ReportQueryProfileVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ReportQueryProfileVO>(response)
}

export async function createReportQueryProfile(
  data: ReportQueryProfileUpsertPayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
  return unwrapResponse<string>(response)
}

export async function updateReportQueryProfile(
  id: Id,
  data: ReportQueryProfileUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
}

export async function setDefaultReportQueryProfile(
  id: Id,
  companyId: Id,
  payload?: ReportQueryProfileActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/default`,
    method: 'post',
    params: {
      companyId: requireCompany(companyId),
      reason: trimToNull(payload?.reason) ?? undefined
    },
    headers: idempotentHeaders()
  })
}

export async function changeReportQueryProfileStatus(
  id: Id,
  companyId: Id,
  payload: ReportQueryProfileActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/status`,
    method: 'post',
    params: {
      companyId: requireCompany(companyId),
      status: trimToNull(payload.status) ?? undefined,
      reason: trimToNull(payload.reason) ?? undefined
    },
    headers: idempotentHeaders()
  })
}
