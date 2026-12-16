import request from '@/utils/request'

import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type {
  Id,
  TaskActionCode,
  TaskChangePayload,
  TaskDispatchPayload,
  TaskPage,
  TaskQueryParams,
  TaskReassignPayload,
  TaskUpdatePayload,
  TaskUpsertPayload,
  SupplyPurchaseTask
} from '@/types/gad/purchase/task'

/**
 * GAD-02.1.4 行政采购任务 API（后端 `SupplyTaskController`，基路径 `/gad/supply/task`）。
 *
 * 契约要点：
 * - 状态动作各走各的端点（dispatch/accept/decline/reassign/change/review/confirm/
 *   close/reopen/cancel），没有通用 updateStatus；
 * - 简单参数（companyId/version/reason 等）走 query（`@RequestParam`），
 *   结构化载荷（分派、改派、变更）走 body（复用 `PurchaseTaskUpsertRequest` 容器）；
 * - 写接口带 `Idempotency-Key` 请求头，每次用户动作生成新键，重放由服务端幂等表兜底；
 * - `GET /{id}/actions` 返回纯字符串数组，是按钮显隐的唯一依据（前端不推断状态机）；
 * - 复核通道：reviewChange 的 `version` 是任务版本（CAS 顺带 +1），不是变更行版本。
 */

const BASE_URL = '/gad/supply/task'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，采购任务必须按公司隔离查询')
  }
  return value
}

/** Idempotency-Key：浏览器原生 UUID v4，无则退化时间戳+随机串 */
function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-tk-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listTasks(query: TaskQueryParams): Promise<TaskPage> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...query, companyId }
  })
  return normalizePage<SupplyPurchaseTask>(unwrapResponse<unknown>(response))
}

export async function getTask(id: Id, companyId: Id): Promise<SupplyPurchaseTask> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<SupplyPurchaseTask>(response)
}

/** 服务端计算的可执行动作（按钮显隐唯一来源） */
export async function getTaskActions(id: Id, companyId: Id): Promise<TaskActionCode[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/actions`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  const rows = normalizeRows<unknown>(unwrapResponse<unknown>(response))
  return rows.filter((item): item is TaskActionCode => typeof item === 'string')
}

// ---------------------------------------------------------------- 建档/编辑

export async function createTask(data: TaskUpsertPayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

export async function updateTask(id: Id, data: TaskUpdatePayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}

export async function removeTaskDraft(
  id: Id,
  params: { companyId: Id; version: number }
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'delete',
    params: { companyId: requireCompany(params.companyId), version: params.version },
    headers: idempotentHeaders()
  })
}

// ---------------------------------------------------------------- 分派/受理

/** 分派（DRAFT→ASSIGNED）/ 整体改派（ASSIGNED→ASSIGNED，受理后作废） */
export async function dispatchTask(id: Id, data: TaskDispatchPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/dispatch`,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}

/** 负责人受理（复核轨 PENDING→ACCEPTED，业务轨 ASSIGNED→IN_PROGRESS） */
export async function acceptTask(
  id: Id,
  params: { companyId: Id; version: number; remark?: string }
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/accept`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      ...(params.remark ? { remark: params.remark } : {})
    },
    headers: idempotentHeaders()
  })
}

/** 拒绝分派：任务转取消 + 明细行取消 + 请购分配量回退（同事务） */
export async function declineTask(
  id: Id,
  params: { companyId: Id; version: number; reason: string }
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/decline`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      reason: params.reason
    },
    headers: idempotentHeaders()
  })
}

/** 部分数量改派（即生效通道；0 = 取消该行；不得低于已执行量） */
export async function reassignTask(id: Id, data: TaskReassignPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/reassign`,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}

// ---------------------------------------------------------------- 变更/复核

/** 提交变更申请，返回变更行 ID */
export async function requestTaskChange(id: Id, data: TaskChangePayload): Promise<Id> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/change`,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

/**
 * 变更复核：APPROVED 仅落复核结论（≠ 业务生效）；
 * version 为任务当前版本（服务端 CAS 顺带 +1）。
 */
export async function reviewTaskChange(
  changeId: Id,
  params: { companyId: Id; version: number; approve: boolean; opinion: string }
): Promise<void> {
  await request({
    url: `${BASE_URL}/change/${idPath(changeId)}/review`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      approve: params.approve,
      opinion: params.opinion
    },
    headers: idempotentHeaders()
  })
}

// ---------------------------------------------------------------- 确认/关闭/取消

/** 结果确认（pass=false 即驳回，任务回执行中，confirm 轨 REJECTED） */
export async function confirmTaskResult(
  id: Id,
  params: { companyId: Id; version: number; pass?: boolean; remark?: string }
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      pass: params.pass ?? true,
      ...(params.remark ? { remark: params.remark } : {})
    },
    headers: idempotentHeaders()
  })
}

async function postReasonAction(
  id: Id,
  action: string,
  params: { companyId: Id; version: number; reason: string }
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/${action}`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version,
      reason: params.reason
    },
    headers: idempotentHeaders()
  })
}

export function closeTask(
  id: Id,
  params: { companyId: Id; version: number; reason: string }
): Promise<void> {
  return postReasonAction(id, 'close', params)
}

export function reopenTask(
  id: Id,
  params: { companyId: Id; version: number; reason: string }
): Promise<void> {
  return postReasonAction(id, 'reopen', params)
}

export function cancelTask(
  id: Id,
  params: { companyId: Id; version: number; reason: string }
): Promise<void> {
  return postReasonAction(id, 'cancel', params)
}

// ---------------------------------------------------------------- 错误判定

/**
 * 版本冲突判定：HTTP/业务码 409，或后端「已被他人修改」文案。
 * request 拦截器对业务 code!=200 可能吞 msg，页面按「出错即刷新」兜底。
 */
export function isTaskVersionConflict(error: unknown): boolean {
  const normalized = normalizeError(error)
  if (normalized.httpStatus === 409 || normalized.code === '409') {
    return true
  }
  return normalized.message.includes('已被他人修改')
}
