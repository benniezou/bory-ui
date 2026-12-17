import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  InspectionItemInputPayload,
  InspectionItemVO,
  InspectionPlanQuery,
  InspectionPlanUpsertPayload,
  InspectionPlanVO,
  InspectionRecordActionPayload,
  InspectionRecordDetailVO,
  InspectionRecordQuery,
  InspectionRecordUpsertPayload,
  InspectionRecordVO,
  InspectionRectificationCancelPayload,
  InspectionRectificationCompletePayload,
  InspectionRectificationProcessPayload,
  InspectionRectificationQuery,
  InspectionRectificationRecheckPayload,
  InspectionRectificationVO
} from '@/types/gad/affair/inspection'

/**
 * GAD-09 行政事务 - 行政巡检 API（`/gad/affair/inspection`）。
 *
 * - 计划：`GET/POST /plans`、`GET/PUT /plans/{id}`（修改带 query companyId）、
 *   `POST /plans/{id}/status`、`GET/PUT /plans/{planId}/items`
 *   （整体替换请求体为 `{ companyId, items }` 包装对象）；
 * - 记录：`GET/POST /records`、`GET/PUT /records/{id}`、complete / confirm（无请求体）、
 *   cancel（请求体可空）；
 * - 整改：`GET /rectifications`、`GET /rectifications/{id}`、process / complete / recheck / cancel；
 * - GET 时间参数 inspectionFrom/inspectionTo 后端 @DateTimeFormat 指定 `yyyy-MM-dd HH:mm:ss`，
 *   此处保持空格格式并规范到 19 位；
 * - 所有写接口强制校验 Idempotency-Key，每次调用生成新 UUID。
 */

const BASE_URL = '/gad/affair/inspection'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，行政巡检必须按公司隔离')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-af-ins-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function planUpsertBody(data: InspectionPlanUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    siteId: trimToNull(data.siteId),
    planCode: data.planCode.trim(),
    planName: data.planName.trim(),
    inspectionType: data.inspectionType.trim(),
    locationId: trimToNull(data.locationId),
    frequencyType: trimToNull(data.frequencyType),
    responsibleDepartmentId: trimToNull(data.responsibleDepartmentId),
    responsibleEmployeeId: trimToNull(data.responsibleEmployeeId),
    effectiveFrom: trimToNull(data.effectiveFrom),
    effectiveTo: trimToNull(data.effectiveTo),
    remark: trimToNull(data.remark)
  }
}

function itemInputBody(item: InspectionItemInputPayload): Record<string, unknown> {
  return {
    itemCode: item.itemCode.trim(),
    itemName: item.itemName.trim(),
    itemDescription: trimToNull(item.itemDescription),
    resultType: trimToNull(item.resultType),
    requiredFlag: item.requiredFlag ?? null,
    failureSeverity: trimToNull(item.failureSeverity),
    sortOrder: item.sortOrder ?? null
  }
}

function recordUpsertBody(data: InspectionRecordUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    planId: trimToNull(data.planId),
    inspectionType: trimToNull(data.inspectionType),
    locationId: trimToNull(data.locationId),
    locationSnapshot: trimToNull(data.locationSnapshot),
    inspectionAt: trimToNull(data.inspectionAt),
    summary: trimToNull(data.summary),
    results: data.results.map((item) => ({
      inspectionItemId: trimToNull(item.inspectionItemId),
      itemNameSnapshot: trimToNull(item.itemNameSnapshot),
      resultValue: trimToNull(item.resultValue),
      resultStatus: item.resultStatus.trim(),
      problemDescription: trimToNull(item.problemDescription),
      rectificationRequired: item.rectificationRequired ?? null,
      fileRelationId: trimToNull(item.fileRelationId)
    }))
  }
}

function recordActionBody(data?: InspectionRecordActionPayload): Record<string, unknown> {
  return {
    reason: trimToNull(data?.reason),
    comment: trimToNull(data?.comment),
    remark: trimToNull(data?.remark)
  }
}

// ---------------------------------------------------------------- 巡检计划

export async function listInspectionPlans(
  query: InspectionPlanQuery
): Promise<PageResult<InspectionPlanVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/plans`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      inspectionType: query.inspectionType?.trim() || undefined,
      planStatus: query.planStatus?.trim() || undefined,
      frequencyType: query.frequencyType?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined
    }
  })
  return normalizePage<InspectionPlanVO>(unwrapResponse<unknown>(response))
}

export async function getInspectionPlan(id: Id, companyId: Id): Promise<InspectionPlanVO> {
  const response = await request({
    url: `${BASE_URL}/plans/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<InspectionPlanVO>(response)
}

export async function createInspectionPlan(data: InspectionPlanUpsertPayload): Promise<string> {
  const response = await request({
    url: `${BASE_URL}/plans`,
    method: 'post',
    data: planUpsertBody(data),
    headers: idempotentHeaders()
  })
  return unwrapResponse<string>(response)
}

export async function updateInspectionPlan(
  id: Id,
  companyId: Id,
  data: InspectionPlanUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/plans/${idPath(id)}`,
    method: 'put',
    params: { companyId: requireCompany(companyId) },
    data: planUpsertBody(data),
    headers: idempotentHeaders()
  })
}

export async function changeInspectionPlanStatus(
  id: Id,
  companyId: Id,
  targetStatus: string
): Promise<void> {
  await request({
    url: `${BASE_URL}/plans/${idPath(id)}/status`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { targetStatus: targetStatus.trim() },
    headers: idempotentHeaders()
  })
}

export async function listInspectionPlanItems(
  planId: Id,
  companyId: Id
): Promise<InspectionItemVO[]> {
  const response = await request({
    url: `${BASE_URL}/plans/${idPath(planId)}/items`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return normalizeRows<InspectionItemVO>(unwrapResponse<unknown>(response))
}

export async function replaceInspectionPlanItems(
  planId: Id,
  companyId: Id,
  items: InspectionItemInputPayload[]
): Promise<InspectionItemVO[]> {
  const company = requireCompany(companyId)
  const response = await request({
    url: `${BASE_URL}/plans/${idPath(planId)}/items`,
    method: 'put',
    params: { companyId: company },
    data: {
      companyId: company,
      items: items.map((item: InspectionItemInputPayload) => itemInputBody(item))
    },
    headers: idempotentHeaders()
  })
  return normalizeRows<InspectionItemVO>(unwrapResponse<unknown>(response))
}

// ---------------------------------------------------------------- 巡检记录

export async function listInspectionRecords(
  query: InspectionRecordQuery
): Promise<PageResult<InspectionRecordVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/records`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      planId: query.planId?.trim() || undefined,
      recordStatus: query.recordStatus?.trim() || undefined,
      inspectionResult: query.inspectionResult?.trim() || undefined,
      inspectionType: query.inspectionType?.trim() || undefined,
      locationId: query.locationId?.trim() || undefined,
      inspectorId: query.inspectorId?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined,
      inspectionFrom: toSpaceDateTime(query.inspectionFrom),
      inspectionTo: toSpaceDateTime(query.inspectionTo)
    }
  })
  return normalizePage<InspectionRecordVO>(unwrapResponse<unknown>(response))
}

export async function getInspectionRecord(
  id: Id,
  companyId: Id
): Promise<InspectionRecordDetailVO> {
  const response = await request({
    url: `${BASE_URL}/records/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<InspectionRecordDetailVO>(response)
}

export async function createInspectionRecord(data: InspectionRecordUpsertPayload): Promise<string> {
  const response = await request({
    url: `${BASE_URL}/records`,
    method: 'post',
    data: recordUpsertBody(data),
    headers: idempotentHeaders()
  })
  return unwrapResponse<string>(response)
}

export async function updateInspectionRecord(
  id: Id,
  companyId: Id,
  data: InspectionRecordUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/records/${idPath(id)}`,
    method: 'put',
    params: { companyId: requireCompany(companyId) },
    data: recordUpsertBody(data),
    headers: idempotentHeaders()
  })
}

export async function completeInspectionRecord(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/records/${idPath(id)}/complete`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function confirmInspectionRecord(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/records/${idPath(id)}/confirm`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function cancelInspectionRecord(
  id: Id,
  companyId: Id,
  data?: InspectionRecordActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/records/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: recordActionBody(data),
    headers: idempotentHeaders()
  })
}

// ---------------------------------------------------------------- 整改记录

export async function listInspectionRectifications(
  query: InspectionRectificationQuery
): Promise<PageResult<InspectionRectificationVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/rectifications`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      rectificationStatus: query.rectificationStatus?.trim() || undefined,
      responsibleEmployeeId: query.responsibleEmployeeId?.trim() || undefined,
      inspectionResultId: query.inspectionResultId?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined,
      overdueOnly: query.overdueOnly === true ? true : undefined
    }
  })
  return normalizePage<InspectionRectificationVO>(unwrapResponse<unknown>(response))
}

export async function getInspectionRectification(
  id: Id,
  companyId: Id
): Promise<InspectionRectificationVO> {
  const response = await request({
    url: `${BASE_URL}/rectifications/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<InspectionRectificationVO>(response)
}

export async function processInspectionRectification(
  id: Id,
  companyId: Id,
  data?: InspectionRectificationProcessPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/rectifications/${idPath(id)}/process`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: {
      responsibleDepartmentId: trimToNull(data?.responsibleDepartmentId),
      responsibleEmployeeId: trimToNull(data?.responsibleEmployeeId),
      expectedCompleteAt: trimToNull(data?.expectedCompleteAt)
    },
    headers: idempotentHeaders()
  })
}

export async function completeInspectionRectification(
  id: Id,
  companyId: Id,
  data: InspectionRectificationCompletePayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/rectifications/${idPath(id)}/complete`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { completionDescription: data.completionDescription.trim() },
    headers: idempotentHeaders()
  })
}

export async function recheckInspectionRectification(
  id: Id,
  companyId: Id,
  data: InspectionRectificationRecheckPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/rectifications/${idPath(id)}/recheck`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: {
      decision: data.decision.trim(),
      remark: trimToNull(data.remark)
    },
    headers: idempotentHeaders()
  })
}

export async function cancelInspectionRectification(
  id: Id,
  companyId: Id,
  data?: InspectionRectificationCancelPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/rectifications/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: {
      reason: trimToNull(data?.reason),
      comment: trimToNull(data?.comment),
      remark: trimToNull(data?.remark)
    },
    headers: idempotentHeaders()
  })
}
