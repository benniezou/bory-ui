import request from '@/utils/request'

import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type {
  ExceptionActionEndpoint,
  ExceptionActionForm,
  ExceptionPage,
  ExceptionQuery,
  ExceptionUpsertForm,
  ExceptionVO,
  Id
} from '@/types/gad/purchase/exception'

/**
 * GAD-02.1.10 异常工单 API（后端 `SupplyExceptionController`，基路径 `/gad/supply/exception`）。
 *
 * 契约要点：
 * - 状态动作各走独立端点（assign / process / resolve / submit-review / review /
 *   reject-review / close / reopen / cancel / escalate），body 统一 `ExceptionActionRequest`；
 * - 所有写端点要求 `Idempotency-Key` 请求头（这里自动注入）与 `version` 乐观锁；
 * - `PUT /{id}` 更正登记信息沿用 `:add` 权限码（后端没有独立 edit 码）；
 * - 状态机、自审排除、关闭检查清单全部服务端裁决，前端只按 `availableActions` 出按钮。
 */

const BASE_URL = '/gad/supply/exception'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，异常工单必须按公司隔离查询')
  }
  return value
}

function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-ex-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listExceptions(query: ExceptionQuery): Promise<ExceptionPage> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...query, companyId }
  })
  return normalizePage<ExceptionVO>(unwrapResponse<unknown>(response))
}

export async function getException(id: Id, companyId: Id): Promise<ExceptionVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ExceptionVO>(response)
}

/** 服务端裁决的可执行动作（状态 × 权限码 × 自审禁止），按钮显隐唯一依据 */
export async function getExceptionActions(id: Id, companyId: Id): Promise<string[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/actions`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  const rows = normalizeRows<unknown>(unwrapResponse<unknown>(response))
  return rows.filter((item): item is string => typeof item === 'string')
}

// ---------------------------------------------------------------- 建单 / 更正

/** 新建工单：同源未关闭异常防重，重复时服务端直接拒绝并回既有单号文案 */
export async function createException(data: ExceptionUpsertForm): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

/** 更正登记信息（不动状态；权限码沿用 :add；终态单服务端拒绝） */
export async function updateException(id: Id, data: ExceptionUpsertForm): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: { ...data, id, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}

// ---------------------------------------------------------------- 状态动作

export async function runExceptionAction(
  id: Id,
  action: ExceptionActionEndpoint,
  form: ExceptionActionForm
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/${action}`,
    method: 'post',
    data: { ...form, id, companyId: requireCompany(form.companyId) },
    headers: idempotentHeaders()
  })
}

export function assignException(id: Id, form: ExceptionActionForm): Promise<void> {
  return runExceptionAction(id, 'assign', form)
}

export function processException(id: Id, form: ExceptionActionForm): Promise<void> {
  return runExceptionAction(id, 'process', form)
}

export function resolveException(id: Id, form: ExceptionActionForm): Promise<void> {
  return runExceptionAction(id, 'resolve', form)
}

export function submitReviewException(id: Id, form: ExceptionActionForm): Promise<void> {
  return runExceptionAction(id, 'submit-review', form)
}

export function reviewApproveException(id: Id, form: ExceptionActionForm): Promise<void> {
  return runExceptionAction(id, 'review', form)
}

export function reviewRejectException(id: Id, form: ExceptionActionForm): Promise<void> {
  return runExceptionAction(id, 'reject-review', form)
}

export function closeException(id: Id, form: ExceptionActionForm): Promise<void> {
  return runExceptionAction(id, 'close', form)
}

export function reopenException(id: Id, form: ExceptionActionForm): Promise<void> {
  return runExceptionAction(id, 'reopen', form)
}

export function cancelException(id: Id, form: ExceptionActionForm): Promise<void> {
  return runExceptionAction(id, 'cancel', form)
}

export function escalateException(id: Id, form: ExceptionActionForm): Promise<void> {
  return runExceptionAction(id, 'escalate', form)
}

// ---------------------------------------------------------------- 错误判定

/** 动作端点返回服务端裁决说明（如状态机拒绝），统一交给页面展示原文 */
export function isExceptionVersionConflict(error: unknown): boolean {
  const normalized = normalizeError(error)
  if (normalized.httpStatus === 409 || normalized.code === '409') {
    return true
  }
  return normalized.message.includes('已被他人修改') || normalized.message.includes('并发冲突')
}
