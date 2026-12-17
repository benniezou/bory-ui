import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  AffairFileBindPayload,
  AffairFileUnbindPayload,
  AffairFileVO,
  AffairHistoryQuery,
  AffairHistoryVO
} from '@/types/gad/affair/affair-history'

/**
 * GAD-09 行政事务 - 行政事务档案 API（`/gad/affair/history`）。
 *
 * - 历史列表 `GET /list` / 详情 `GET /{id}?companyId=`；
 * - 时间参数 operatedFrom/operatedTo 后端 @DateTimeFormat 指定 `yyyy-MM-dd HH:mm:ss`，
 *   此处保持空格格式并规范到 19 位；
 * - 附件：`GET /files?companyId=&businessType=&businessId=`（三参均必填，仅返回 ACTIVE）、
 *   `POST /files/bind` 返回附件关系 ID、`POST /files/unbind` 解除绑定；
 * - 写接口强制校验 Idempotency-Key，每次调用生成新 UUID。
 */

const BASE_URL = '/gad/affair/history'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，行政事务档案必须按公司隔离')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-af-hist-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function trimToNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function toSpaceDateTime(value?: string | null): string | undefined {
  const text = (value ?? '').trim()
  if (text === '') return undefined
  return text.replace('T', ' ').slice(0, 19)
}

export async function listAffairHistories(
  query: AffairHistoryQuery
): Promise<PageResult<AffairHistoryVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      businessType: query.businessType?.trim() || undefined,
      businessId: query.businessId?.trim() || undefined,
      changeType: query.changeType?.trim() || undefined,
      operatorId: query.operatorId?.trim() || undefined,
      operatedFrom: toSpaceDateTime(query.operatedFrom),
      operatedTo: toSpaceDateTime(query.operatedTo)
    }
  })
  return normalizePage<AffairHistoryVO>(unwrapResponse<unknown>(response))
}

export async function getAffairHistory(id: Id, companyId: Id): Promise<AffairHistoryVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<AffairHistoryVO>(response)
}

export async function listAffairFiles(
  companyId: Id,
  businessType: string,
  businessId: Id
): Promise<AffairFileVO[]> {
  const response = await request({
    url: `${BASE_URL}/files`,
    method: 'get',
    params: {
      companyId: requireCompany(companyId),
      businessType: businessType.trim(),
      businessId: String(businessId).trim()
    }
  })
  return normalizeRows<AffairFileVO>(unwrapResponse<unknown>(response))
}

export async function bindAffairFile(data: AffairFileBindPayload): Promise<string> {
  const response = await request({
    url: `${BASE_URL}/files/bind`,
    method: 'post',
    data: {
      companyId: requireCompany(data.companyId),
      businessType: data.businessType.trim(),
      businessId: data.businessId.trim(),
      fileRelationId: data.fileRelationId.trim(),
      fileCategory: data.fileCategory.trim(),
      isCover: data.isCover ?? 0
    },
    headers: idempotentHeaders()
  })
  return unwrapResponse<string>(response)
}

export async function unbindAffairFile(data: AffairFileUnbindPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/files/unbind`,
    method: 'post',
    data: {
      companyId: requireCompany(data.companyId),
      businessType: data.businessType.trim(),
      businessId: data.businessId.trim(),
      fileRelationId: data.fileRelationId.trim()
    },
    headers: idempotentHeaders()
  })
}
