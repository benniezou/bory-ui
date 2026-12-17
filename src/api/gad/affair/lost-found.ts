import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  LostFoundActionPayload,
  LostFoundClaimPayload,
  LostFoundClaimQuery,
  LostFoundClaimVO,
  LostFoundRecordQuery,
  LostFoundRecordUpsertPayload,
  LostFoundRecordVO
} from '@/types/gad/affair/lost-found'

/**
 * GAD-09 行政事务 - 失物招领 API（`/gad/affair/lost-found`）。
 *
 * - 记录：列表 / 详情 / 新增 / 修改 / 入库 / 移交 / 销毁 / 关闭，以及 `GET /{id}/claims`；
 * - 认领：`GET /claims` 分页 / `GET /claims/{claimId}` 详情 / `POST /claims` 提交 /
 *   核验 verify / 批准 approve / 驳回 reject / 发放 deliver / 确认 confirm / 取消 cancel；
 * - 写接口 body 携带 companyId（动作接口 companyId 走 query），全部强制校验 Idempotency-Key。
 */

const BASE_URL = '/gad/affair/lost-found'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，失物招领必须按公司隔离')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-af-lf-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function trimToNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function upsertBody(data: LostFoundRecordUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    siteId: trimToNull(data.siteId),
    recordType: data.recordType.trim(),
    itemCategory: data.itemCategory.trim(),
    itemName: data.itemName.trim(),
    itemDescription: trimToNull(data.itemDescription),
    foundLocationId: trimToNull(data.foundLocationId),
    foundLocationSnapshot: trimToNull(data.foundLocationSnapshot),
    foundAt: trimToNull(data.foundAt),
    ownerEmployeeId: trimToNull(data.ownerEmployeeId),
    ownerName: trimToNull(data.ownerName),
    retentionUntil: trimToNull(data.retentionUntil),
    fileRelationId: trimToNull(data.fileRelationId),
    remark: trimToNull(data.remark)
  }
}

function actionBody(data?: LostFoundActionPayload): Record<string, unknown> {
  return {
    reason: trimToNull(data?.reason),
    comment: trimToNull(data?.comment),
    remark: trimToNull(data?.remark),
    storageLocationId: trimToNull(data?.storageLocationId),
    custodianId: trimToNull(data?.custodianId),
    retentionUntil: trimToNull(data?.retentionUntil)
  }
}

export async function listLostFoundRecords(
  query: LostFoundRecordQuery
): Promise<PageResult<LostFoundRecordVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      recordType: query.recordType?.trim() || undefined,
      itemStatus: query.itemStatus?.trim() || undefined,
      itemCategory: query.itemCategory?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<LostFoundRecordVO>(unwrapResponse<unknown>(response))
}

export async function getLostFoundRecord(id: Id, companyId: Id): Promise<LostFoundRecordVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<LostFoundRecordVO>(response)
}

export async function listLostFoundRecordClaims(
  id: Id,
  companyId: Id
): Promise<LostFoundClaimVO[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/claims`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return normalizeRows<LostFoundClaimVO>(unwrapResponse<unknown>(response))
}

export async function createLostFoundRecord(data: LostFoundRecordUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
  return unwrapResponse<string>(response)
}

export async function updateLostFoundRecord(
  id: Id,
  data: LostFoundRecordUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
}

export async function storeLostFoundRecord(
  id: Id,
  companyId: Id,
  data?: LostFoundActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/store`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function transferLostFoundRecord(
  id: Id,
  companyId: Id,
  data?: LostFoundActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/transfer`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function destroyLostFoundRecord(
  id: Id,
  companyId: Id,
  data?: LostFoundActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/destroy`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function closeLostFoundRecord(
  id: Id,
  companyId: Id,
  data?: LostFoundActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/close`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function listLostFoundClaims(
  query: LostFoundClaimQuery
): Promise<PageResult<LostFoundClaimVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/claims`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      claimStatus: query.claimStatus?.trim() || undefined,
      lostFoundId: query.lostFoundId?.trim() || undefined,
      claimantEmployeeId: query.claimantEmployeeId?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<LostFoundClaimVO>(unwrapResponse<unknown>(response))
}

export async function getLostFoundClaim(claimId: Id, companyId: Id): Promise<LostFoundClaimVO> {
  const response = await request({
    url: `${BASE_URL}/claims/${idPath(claimId)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<LostFoundClaimVO>(response)
}

export async function submitLostFoundClaim(data: LostFoundClaimPayload): Promise<string> {
  const response = await request({
    url: `${BASE_URL}/claims`,
    method: 'post',
    data: {
      companyId: requireCompany(data.companyId),
      lostFoundId: data.lostFoundId.trim(),
      claimantEmployeeId: data.claimantEmployeeId.trim(),
      claimantName: data.claimantName.trim(),
      claimantDepartmentId: trimToNull(data.claimantDepartmentId),
      claimDescription: data.claimDescription.trim(),
      remark: trimToNull(data.remark)
    },
    headers: idempotentHeaders()
  })
  return unwrapResponse<string>(response)
}

export async function verifyLostFoundClaim(
  claimId: Id,
  companyId: Id,
  data?: LostFoundActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/claims/${idPath(claimId)}/verify`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function approveLostFoundClaim(
  claimId: Id,
  companyId: Id,
  data?: LostFoundActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/claims/${idPath(claimId)}/approve`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function rejectLostFoundClaim(
  claimId: Id,
  companyId: Id,
  data?: LostFoundActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/claims/${idPath(claimId)}/reject`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function deliverLostFoundClaim(
  claimId: Id,
  companyId: Id,
  data?: LostFoundActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/claims/${idPath(claimId)}/deliver`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function confirmLostFoundClaim(claimId: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/claims/${idPath(claimId)}/confirm`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function cancelLostFoundClaim(
  claimId: Id,
  companyId: Id,
  data?: LostFoundActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/claims/${idPath(claimId)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}
