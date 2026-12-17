import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  Id,
  VehicleDocumentQuery,
  VehicleDocumentStatusPayload,
  VehicleDocumentUpsertPayload,
  VehicleDocumentVO
} from '@/types/gad/vehicle/document'

/**
 * GAD-08.7 车辆证照及其他档案 API（`/gad/vehicle/document`）。
 *
 * - 列表 `GET /list`、详情 `GET /{id}?companyId=`；
 * - 新增 `POST` / 编辑 `PUT /{id}` 提交 `VehicleDocumentUpsertRequest`（已吊销不可改，车辆不可变更）；
 * - 状态变更 `POST /{id}/status`（VALID ⇄ EXPIRED，VALID/EXPIRED → REVOKED 终态）；
 * - 写接口均声明 `Idempotency-Key` 且服务层强制校验，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/vehicle/document'

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司ID，车辆证照必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-vdoc-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function trimOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function idOrNull(value?: Id | null): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text === '' ? null : text
}

function buildUpsertBody(payload: VehicleDocumentUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(payload.companyId),
    vehicleId: payload.vehicleId.trim(),
    documentType: payload.documentType,
    documentNo: trimOrNull(payload.documentNo),
    documentName: payload.documentName.trim(),
    issuingAuthority: trimOrNull(payload.issuingAuthority),
    issueDate: trimOrNull(payload.issueDate),
    expiryDate: trimOrNull(payload.expiryDate),
    fileRelationId: idOrNull(payload.fileRelationId),
    remark: trimOrNull(payload.remark)
  }
}

export async function listDocuments(
  query: VehicleDocumentQuery
): Promise<PageResult<VehicleDocumentVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      vehicleId: query.vehicleId?.trim() || undefined,
      documentType: query.documentType || undefined,
      documentStatus: query.documentStatus || undefined,
      keyword: query.keyword?.trim() || undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<VehicleDocumentVO>(unwrapResponse<unknown>(response))
}

export async function getDocument(id: Id, companyId: Id): Promise<VehicleDocumentVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VehicleDocumentVO>(response)
}

export async function createDocument(payload: VehicleDocumentUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<Id | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateDocument(id: Id, payload: VehicleDocumentUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: buildUpsertBody(payload),
    headers: idempotentHeaders()
  })
}

export async function changeDocumentStatus(
  id: Id,
  payload: VehicleDocumentStatusPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/status`,
    method: 'post',
    params: { companyId: requireCompany(payload.companyId) },
    data: {
      targetStatus: payload.targetStatus,
      reason: trimOrNull(payload.reason)
    },
    headers: idempotentHeaders()
  })
}
