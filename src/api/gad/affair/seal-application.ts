import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  SealApplicationActionPayload,
  SealApplicationDetailVO,
  SealApplicationQuery,
  SealApplicationReviewPayload,
  SealApplicationUpsertPayload,
  SealApplicationUsePayload,
  SealApplicationVO,
  SealUsageRecordVO
} from '@/types/gad/affair/seal-application'

/**
 * GAD-09 行政事务 - 用印申请 API（`/gad/affair/seal-application`）。
 *
 * - 列表 `GET /list`：expectedUseAtFrom/expectedUseAtTo 后端 @DateTimeFormat 指定
 *   `yyyy-MM-dd HH:mm:ss`（空格分隔），此处保持空格格式并规范到 19 位；
 * - 新增 / 修改 body 携带 companyId，修改仅限 DRAFT/RETURNED；
 * - submit/confirm 无请求体；review 请求体必填（decision/comment）；cancel 请求体可空；
 * - use 请求体可空，返回用印记录 ID；
 * - 所有写接口强制校验 Idempotency-Key，每次调用生成新 UUID。
 */

const BASE_URL = '/gad/affair/seal-application'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，用印申请必须按公司隔离')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-af-sa-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function upsertBody(data: SealApplicationUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    sealId: data.sealId.trim(),
    departmentId: trimToNull(data.departmentId),
    documentTitle: data.documentTitle.trim(),
    documentType: trimToNull(data.documentType),
    documentCount: data.documentCount ?? null,
    sealCount: data.sealCount ?? null,
    usagePurpose: data.usagePurpose.trim(),
    externalParty: trimToNull(data.externalParty),
    expectedUseAt: trimToNull(data.expectedUseAt),
    remark: trimToNull(data.remark)
  }
}

function cancelBody(data?: SealApplicationActionPayload): Record<string, unknown> {
  return {
    reason: trimToNull(data?.reason),
    comment: trimToNull(data?.comment),
    remark: trimToNull(data?.remark)
  }
}

export async function listSealApplications(
  query: SealApplicationQuery
): Promise<PageResult<SealApplicationVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      applicationStatus: query.applicationStatus?.trim() || undefined,
      sealId: query.sealId?.trim() || undefined,
      applicantId: query.applicantId?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined,
      expectedUseAtFrom: toSpaceDateTime(query.expectedUseAtFrom),
      expectedUseAtTo: toSpaceDateTime(query.expectedUseAtTo)
    }
  })
  return normalizePage<SealApplicationVO>(unwrapResponse<unknown>(response))
}

export async function getSealApplication(
  id: Id,
  companyId: Id
): Promise<SealApplicationDetailVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<SealApplicationDetailVO>(response)
}

export async function listSealApplicationUsages(
  id: Id,
  companyId: Id
): Promise<SealUsageRecordVO[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/usages`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return normalizeRows<SealUsageRecordVO>(unwrapResponse<unknown>(response))
}

export async function createSealApplication(data: SealApplicationUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
  return unwrapResponse<string>(response)
}

export async function updateSealApplication(
  id: Id,
  data: SealApplicationUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
}

export async function submitSealApplication(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/submit`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function reviewSealApplication(
  id: Id,
  companyId: Id,
  data: SealApplicationReviewPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/review`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: {
      decision: data.decision.trim(),
      comment: trimToNull(data.comment)
    },
    headers: idempotentHeaders()
  })
}

export async function confirmSealApplication(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function cancelSealApplication(
  id: Id,
  companyId: Id,
  data?: SealApplicationActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: cancelBody(data),
    headers: idempotentHeaders()
  })
}

export async function useSealApplication(
  id: Id,
  companyId: Id,
  data?: SealApplicationUsePayload
): Promise<string> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/use`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: {
      actualDocumentCount: data?.actualDocumentCount ?? null,
      actualSealCount: data?.actualSealCount ?? null,
      usedAt: trimToNull(data?.usedAt),
      usageResult: trimToNull(data?.usageResult),
      usageRemark: trimToNull(data?.usageRemark),
      usageLocationId: trimToNull(data?.usageLocationId),
      witnessedBy: trimToNull(data?.witnessedBy),
      documentFileRelationId: trimToNull(data?.documentFileRelationId)
    },
    headers: idempotentHeaders()
  })
  return unwrapResponse<string>(response)
}
