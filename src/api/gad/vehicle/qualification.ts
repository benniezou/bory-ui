import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  QualificationQuery,
  QualificationStatusPayload,
  QualificationUpsertPayload,
  QualificationVO
} from '@/types/gad/vehicle/qualification'

/**
 * GAD-08 驾驶员资格证照 API（`/gad/vehicle/qualification`）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /、PUT /{id}、POST /{id}/status、POST /{id}/verify；
 * - 写请求均携带 Idempotency-Key；
 * - 证照编号按（公司 + 资格类型）唯一；吊销后不可编辑、不可核验，核验仅可一次。
 */

const BASE_URL = '/gad/vehicle/qualification'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，驾驶员资格证照必须按公司隔离')
  }
  return value
}

function trimText(value?: string | null): string | null {
  const text = (value ?? '').trim()
  return text === '' ? null : text
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-vehicle-qualification-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function upsertBody(data: QualificationUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    driverId: data.driverId.trim(),
    qualificationType: data.qualificationType,
    qualificationNo: (data.qualificationNo ?? '').trim(),
    qualificationLevel: trimText(data.qualificationLevel),
    issuingAuthority: trimText(data.issuingAuthority),
    issueDate: trimText(data.issueDate),
    expiryDate: trimText(data.expiryDate),
    fileRelationId: trimText(data.fileRelationId),
    remark: trimText(data.remark)
  }
}

export async function listQualifications(
  query: QualificationQuery
): Promise<PageResult<QualificationVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      driverId: query.driverId?.trim() || undefined,
      qualificationType: query.qualificationType?.trim() || undefined,
      qualificationStatus: query.qualificationStatus?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<QualificationVO>(unwrapResponse<unknown>(response))
}

export async function getQualification(id: Id, companyId: Id): Promise<QualificationVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<QualificationVO>(response)
}

export async function createQualification(data: QualificationUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateQualification(
  id: Id,
  data: QualificationUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
}

export async function changeQualificationStatus(
  id: Id,
  data: QualificationStatusPayload
): Promise<void> {
  const companyId = requireCompany(data.companyId)
  const reason = trimText(data.reason)
  const comment = trimText(data.comment)
  await request({
    url: `${BASE_URL}/${idPath(id)}/status`,
    method: 'post',
    params: {
      companyId,
      targetStatus: data.targetStatus,
      ...(reason === null ? {} : { reason })
    },
    data: {
      targetStatus: data.targetStatus,
      status: data.targetStatus,
      reason,
      comment
    },
    headers: idempotentHeaders()
  })
}

export async function verifyQualification(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/verify`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}
