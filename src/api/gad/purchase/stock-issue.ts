import request from '@/utils/request'

import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type {
  Id,
  StockIssue,
  StockIssueActionCode,
  StockIssuePage,
  StockIssueQueryParams,
  StockIssueUpsertPayload
} from '@/types/gad/purchase/stock-issue'

/**
 * GAD-02.2.2 库存领用出库 API（后端 `SupplyIssueController`，基路径 `/gad/supply/stock/issue`）。
 *
 * 契约要点：
 * - 状态动作各走独立端点（submit/approve/reject/issue/cancel），没有通用 updateStatus；
 *   companyId/reason/comment 一律 query 参数（`@RequestParam`）；
 * - 写接口带 `Idempotency-Key` 请求头，每次用户提交动作生成新键，重放由服务端幂等表兜底；
 * - 按钮显隐只认后端下发的 `availableActions`（列表/详情 VO 均带），前端不推断状态机；
 * - 领用单无 version_no 列：并发保护是「状态前置 CAS」，出错统一按刷新重试口径处理。
 */

const BASE_URL = '/gad/supply/stock/issue'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = String(companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，库存领用必须按公司隔离查询')
  }
  return value
}

/** Idempotency-Key：浏览器原生 UUID v4，无则退化时间戳+随机串 */
function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-si-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listStockIssues(query: StockIssueQueryParams): Promise<StockIssuePage> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...query, companyId: requireCompany(query.companyId) }
  })
  return normalizePage<StockIssue>(unwrapResponse<unknown>(response))
}

export async function getStockIssue(id: Id, companyId: Id): Promise<StockIssue> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<StockIssue>(response)
}

export async function getStockIssueActions(id: Id, companyId: Id): Promise<StockIssueActionCode[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/actions`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  const rows = normalizeRows<unknown>(unwrapResponse<unknown>(response))
  return rows.filter((item): item is StockIssueActionCode => typeof item === 'string')
}

// ---------------------------------------------------------------- 单据维护

export async function createStockIssue(data: StockIssueUpsertPayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

export async function updateStockIssue(id: Id, data: StockIssueUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}

// ---------------------------------------------------------------- 状态动作

async function postAction(
  id: Id,
  action: string,
  params: { companyId: Id; comment?: string; reason?: string }
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/${action}`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      ...(params.comment ? { comment: params.comment } : {}),
      ...(params.reason ? { reason: params.reason } : {})
    },
    headers: idempotentHeaders()
  })
}

export function submitStockIssue(id: Id, companyId: Id): Promise<void> {
  return postAction(id, 'submit', { companyId })
}

/** 审批通过（审核人 ≠ 提交人，服务端校验） */
export function approveStockIssue(id: Id, companyId: Id, comment?: string): Promise<void> {
  return postAction(id, 'approve', { companyId, comment })
}

export function rejectStockIssue(id: Id, companyId: Id, reason: string): Promise<void> {
  return postAction(id, 'reject', { companyId, reason })
}

/** 发放过账：余额扣减 + 每行流水，单事务；可用量不足由后端翻译成可读错误 */
export function issueStockIssue(id: Id, companyId: Id): Promise<void> {
  return postAction(id, 'issue', { companyId })
}

/** ISSUED 后不可取消（ISSUE-X07），退回走退库单 */
export function cancelStockIssue(id: Id, companyId: Id, reason: string): Promise<void> {
  return postAction(id, 'cancel', { companyId, reason })
}

export async function removeStockIssue(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'delete',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

// ---------------------------------------------------------------- 错误判定

/** 状态 CAS 冲突/余额类错误统一按「刷新后重试」收敛展示 */
export function isStockIssueConflict(error: unknown): boolean {
  const normalized = normalizeError(error)
  return /刷新|并发|状态|可用量|库存记录/.test(normalized.message)
}
