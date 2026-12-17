import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ReportDataQualityCheckQuery,
  ReportDataQualityCheckRecordPayload,
  ReportDataQualityCheckVO
} from '@/types/gad/report/governance-data-quality-check'

/**
 * GAD-11 报表数据质量检查 API（`/gad/report/data-quality-check`）。
 *
 * - 列表 `GET /list`（时间范围参数由 `yyyy-MM-dd HH:mm:ss` 转为 ISO `T` 分隔）；
 * - 详情 `GET /{id}?companyId=`；
 * - 登记 `POST`（只登记，无修改/删除；checkNo 由服务端发号，不接受手工填写）；
 * - 写接口生成新的 `Idempotency-Key`；`checkedAt` 在 JSON 体中按 `yyyy-MM-dd HH:mm:ss` 传递。
 */

const BASE_URL = '/gad/report/data-quality-check'

function idPath(id: string | number): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: string | number | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司ID，数据质量检查必须按公司上下文操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-rpt-dqc-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function toQueryDateTime(value?: string | null): string | undefined {
  const text = value === null || value === undefined ? '' : value.trim()
  if (text === '') return undefined
  return text.includes('T') ? text : text.replace(' ', 'T')
}

export async function listReportDataQualityChecks(
  query: ReportDataQualityCheckQuery
): Promise<PageResult<ReportDataQualityCheckVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      sourceDomain: query.sourceDomain?.trim() || undefined,
      datasetId: query.datasetId?.trim() || undefined,
      checkType: query.checkType || undefined,
      checkResult: query.checkResult || undefined,
      checkedFrom: toQueryDateTime(query.checkedFrom),
      checkedTo: toQueryDateTime(query.checkedTo),
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<ReportDataQualityCheckVO>(unwrapResponse<unknown>(response))
}

export async function getReportDataQualityCheck(
  id: string | number,
  companyId: string | number
): Promise<ReportDataQualityCheckVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ReportDataQualityCheckVO>(response)
}

export async function recordReportDataQualityCheck(
  payload: ReportDataQualityCheckRecordPayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      companyId: requireCompany(payload.companyId),
      sourceDomain: payload.sourceDomain.trim(),
      datasetId: idOrNull(payload.datasetId),
      checkType: payload.checkType,
      checkDescription: payload.checkDescription.trim(),
      expectedValue: trimOrNull(payload.expectedValue),
      actualValue: trimOrNull(payload.actualValue),
      affectedCount: payload.affectedCount ?? null,
      checkResult: payload.checkResult,
      checkDetails: trimOrNull(payload.checkDetails),
      checkedAt: trimOrNull(payload.checkedAt),
      reason: trimOrNull(payload.reason)
    },
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}
