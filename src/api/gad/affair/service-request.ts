import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ServiceEvaluationPayload,
  ServiceEvaluationVO,
  ServiceHandlingRecordVO,
  ServiceRequestActionPayload,
  ServiceRequestDetailVO,
  ServiceRequestQuery,
  ServiceRequestUpsertPayload,
  ServiceRequestVO
} from '@/types/gad/affair/service-request'

/**
 * GAD-09 行政事务 - 行政服务申请 API（`/gad/affair/service-request`）。
 *
 * - GET 查询 `requestedFrom/requestedTo` 为未标注 @DateTimeFormat 的 LocalDateTime，按约定转 ISO `T`；
 * - 新增 / 修改为草稿保存（body 携带 companyId）；提交、受理、驳回、指派、转交、处理、等待、
 *   完成、确认、重开、撤回、取消均为 `POST /{id}/xxx?companyId=`，请求体可空；
 * - 评价 `POST /{id}/evaluation?companyId=` 请求体必填（服务评分 1-5 必填）；
 * - 所有写接口强制校验 Idempotency-Key，每次调用生成新 UUID。
 */

const BASE_URL = '/gad/affair/service-request'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，行政服务申请必须按公司隔离')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-af-sr-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function trimToNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function toQueryDateTime(value?: string | null): string | undefined {
  const text = (value ?? '').trim()
  if (text === '') return undefined
  return text.replace('T', ' ').replace(' ', 'T').slice(0, 19)
}

function upsertBody(data: ServiceRequestUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    siteId: trimToNull(data.siteId),
    serviceItemId: data.serviceItemId.trim(),
    departmentId: trimToNull(data.departmentId),
    departmentName: trimToNull(data.departmentName),
    contactMobile: trimToNull(data.contactMobile),
    requestTitle: data.requestTitle.trim(),
    requestDescription: trimToNull(data.requestDescription),
    priority: trimToNull(data.priority),
    requestedAt: trimToNull(data.requestedAt),
    expectedCompleteAt: trimToNull(data.expectedCompleteAt),
    locationId: trimToNull(data.locationId),
    locationSnapshot: trimToNull(data.locationSnapshot),
    remark: trimToNull(data.remark),
    lines: data.lines.map((line) => ({
      requirementId: trimToNull(line.requirementId),
      lineName: line.lineName.trim(),
      lineDescription: trimToNull(line.lineDescription),
      requestedQuantity: line.requestedQuantity ?? null,
      unitCode: trimToNull(line.unitCode)
    }))
  }
}

function actionBody(data?: ServiceRequestActionPayload): Record<string, unknown> {
  return {
    reason: trimToNull(data?.reason),
    comment: trimToNull(data?.comment),
    nextHandlerId: trimToNull(data?.nextHandlerId),
    handlingResult: trimToNull(data?.handlingResult),
    handlingRemark: trimToNull(data?.handlingRemark),
    resultDescription: trimToNull(data?.resultDescription)
  }
}

export async function listServiceRequests(
  query: ServiceRequestQuery
): Promise<PageResult<ServiceRequestVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      requestStatus: query.requestStatus?.trim() || undefined,
      serviceItemId: query.serviceItemId?.trim() || undefined,
      applicantId: query.applicantId?.trim() || undefined,
      priority: query.priority?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined,
      requestedFrom: toQueryDateTime(query.requestedFrom),
      requestedTo: toQueryDateTime(query.requestedTo)
    }
  })
  return normalizePage<ServiceRequestVO>(unwrapResponse<unknown>(response))
}

export async function getServiceRequest(id: Id, companyId: Id): Promise<ServiceRequestDetailVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ServiceRequestDetailVO>(response)
}

export async function listServiceRequestHandlingRecords(
  id: Id,
  companyId: Id
): Promise<ServiceHandlingRecordVO[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/handling-records`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return normalizeRows<ServiceHandlingRecordVO>(unwrapResponse<unknown>(response))
}

export async function getServiceRequestEvaluation(
  id: Id,
  companyId: Id
): Promise<ServiceEvaluationVO | null> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/evaluation`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ServiceEvaluationVO | null>(response)
}

export async function createServiceRequest(data: ServiceRequestUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
  return unwrapResponse<string>(response)
}

export async function updateServiceRequest(
  id: Id,
  data: ServiceRequestUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
}

export async function submitServiceRequest(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/submit`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function acceptServiceRequest(
  id: Id,
  companyId: Id,
  data?: ServiceRequestActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/accept`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function rejectServiceRequest(
  id: Id,
  companyId: Id,
  data?: ServiceRequestActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/reject`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function assignServiceRequest(
  id: Id,
  companyId: Id,
  data?: ServiceRequestActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/assign`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function transferServiceRequest(
  id: Id,
  companyId: Id,
  data?: ServiceRequestActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/transfer`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function processServiceRequest(
  id: Id,
  companyId: Id,
  data?: ServiceRequestActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/process`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function waitServiceRequest(
  id: Id,
  companyId: Id,
  data?: ServiceRequestActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/wait`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function completeServiceRequest(
  id: Id,
  companyId: Id,
  data?: ServiceRequestActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/complete`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function confirmServiceRequest(
  id: Id,
  companyId: Id,
  data?: ServiceRequestActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function reopenServiceRequest(
  id: Id,
  companyId: Id,
  data?: ServiceRequestActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/reopen`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function withdrawServiceRequest(
  id: Id,
  companyId: Id,
  data?: ServiceRequestActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/withdraw`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function cancelServiceRequest(
  id: Id,
  companyId: Id,
  data?: ServiceRequestActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function evaluateServiceRequest(
  id: Id,
  companyId: Id,
  data: ServiceEvaluationPayload
): Promise<string> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/evaluation`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: {
      serviceScore: data.serviceScore,
      responseScore: data.responseScore ?? null,
      qualityScore: data.qualityScore ?? null,
      evaluationContent: trimToNull(data.evaluationContent)
    },
    headers: idempotentHeaders()
  })
  return unwrapResponse<string>(response)
}
