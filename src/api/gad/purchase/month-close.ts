import request from '@/utils/request'

import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type {
  Id,
  MonthCloseActionCode,
  MonthClosePage,
  MonthCloseQueryParams,
  MonthCloseSnapshot,
  MonthCloseUpsertPayload,
  ReconciliationActionCode,
  ReconciliationDiff,
  ReconciliationDiffUpsertPayload,
  ReconciliationPage,
  ReconciliationQueryParams,
  SupplyMonthClose
} from '@/types/gad/purchase/month-close'

/**
 * GAD-02.1.8 月度结账 + 对账差异 API。
 *
 * 后端合同：
 * - `SupplyMonthCloseController`（`/gad/supply/month-close`）：list / {id} / {id}/snapshots /
 *   closed-periods / run / {id}/submit / {id}/review / {id}/reopen / {id}/cancel；
 * - `SupplyReconciliationController`（`/gad/supply/reconciliation`）：list / {id} / carry-list /
 *   POST 登记 / PUT {id} / {id}/process / {id}/close；结转无 HTTP 入口（月结 run 内同事务触发）。
 *
 * 契约规则：
 * - 写接口带 `Idempotency-Key` 请求头（`crypto.randomUUID()`），重放由服务端幂等表兜底；
 * - submit 用 query（companyId/version），review/reopen/cancel 用 body（后端注入 id）；
 * - 版本冲突（409 / 「已被他人修改」）由页面 catch 后刷新列表兜底。
 */

const CLOSE_URL = '/gad/supply/month-close'
const RECON_URL = '/gad/supply/reconciliation'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').toString().trim()
  if (value === '') {
    throw new Error('缺少公司上下文，月度结账与对账差异必须按公司隔离查询')
  }
  return value
}

/** Idempotency-Key：浏览器原生 UUID v4，无则退化时间戳+随机串。 */
function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-mc-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 月度结账查询

export async function listMonthCloses(query: MonthCloseQueryParams): Promise<MonthClosePage> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${CLOSE_URL}/list`,
    method: 'get',
    params: { ...query, companyId }
  })
  return normalizePage<SupplyMonthClose>(unwrapResponse<unknown>(response))
}

export async function getMonthClose(id: Id, companyId: Id): Promise<SupplyMonthClose> {
  const response = await request({
    url: `${CLOSE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<SupplyMonthClose>(response)
}

/** 冻结快照：报表与追溯只认快照不认现值。snapshotType 空则全量返回。 */
export async function listMonthCloseSnapshots(
  id: Id,
  companyId: Id,
  snapshotType?: string
): Promise<MonthCloseSnapshot[]> {
  const response = await request({
    url: `${CLOSE_URL}/${idPath(id)}/snapshots`,
    method: 'get',
    params: {
      companyId: requireCompany(companyId),
      snapshotType: snapshotType || undefined
    }
  })
  return normalizeRows<MonthCloseSnapshot>(unwrapResponse<unknown>(response))
}

/** 已锁期间清单（结账批次状态 PROVISIONAL/FINAL 视为已关闭）。 */
export async function listClosedPeriods(companyId: Id): Promise<string[]> {
  const response = await request({
    url: `${CLOSE_URL}/closed-periods`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return normalizeRows<unknown>(unwrapResponse<unknown>(response)).filter(
    (item): item is string => typeof item === 'string'
  )
}

// ---------------------------------------------------------------- 月度结账动作

/** 生成 / 重跑结账批次与快照；已生效期间拒绝重跑，需先反结账。返回新批次 ID。 */
export async function runMonthClose(data: MonthCloseUpsertPayload): Promise<Id> {
  const response = await request({
    url: `${CLOSE_URL}/run`,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

export async function submitMonthClose(
  id: Id,
  params: { companyId: Id; version: number }
): Promise<void> {
  await request({
    url: `${CLOSE_URL}/${idPath(id)}/submit`,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      version: params.version
    },
    headers: idempotentHeaders()
  })
}

/** 复核：approved=true 固化 PROVISIONAL/FINAL；驳回 opinion 必填，复核人 ≠ 提交人由服务端裁决。 */
export async function reviewMonthClose(id: Id, data: MonthCloseUpsertPayload): Promise<void> {
  await request({
    url: `${CLOSE_URL}/${idPath(id)}/review`,
    method: 'post',
    data: { ...data, id, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}

/** 反结账：批次转 CANCELLED、期间恢复可写，reason 必填。 */
export async function reopenMonthClose(id: Id, data: MonthCloseUpsertPayload): Promise<void> {
  await request({
    url: `${CLOSE_URL}/${idPath(id)}/reopen`,
    method: 'post',
    data: { ...data, id, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}

/** 取消未生效批次（DRAFT/SUBMITTED/REJECTED），reason 必填。 */
export async function cancelMonthClose(id: Id, data: MonthCloseUpsertPayload): Promise<void> {
  await request({
    url: `${CLOSE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    data: { ...data, id, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}

// ---------------------------------------------------------------- 对账差异查询

export async function listReconciliationDiffs(
  query: ReconciliationQueryParams
): Promise<ReconciliationPage> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${RECON_URL}/list`,
    method: 'get',
    params: { ...query, companyId }
  })
  return normalizePage<ReconciliationDiff>(unwrapResponse<unknown>(response))
}

export async function getReconciliationDiff(id: Id, companyId: Id): Promise<ReconciliationDiff> {
  const response = await request({
    url: `${RECON_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ReconciliationDiff>(response)
}

/** 结转清单：某期间之前仍未结的差异（月结准备与 PR-10 用）。 */
export async function listReconciliationCarry(
  companyId: Id,
  periodKey: string
): Promise<ReconciliationDiff[]> {
  const response = await request({
    url: `${RECON_URL}/carry-list`,
    method: 'get',
    params: { companyId: requireCompany(companyId), periodKey }
  })
  return normalizeRows<ReconciliationDiff>(unwrapResponse<unknown>(response))
}

// ---------------------------------------------------------------- 对账差异动作

export async function registerReconciliationDiff(
  data: ReconciliationDiffUpsertPayload
): Promise<Id> {
  const response = await request({
    url: RECON_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

/** 更正左右口径 / 维度 / 责任人，不动状态轨；已关闭差异不可改。 */
export async function updateReconciliationDiff(
  id: Id,
  data: ReconciliationDiffUpsertPayload
): Promise<void> {
  await request({
    url: `${RECON_URL}/${idPath(id)}`,
    method: 'put',
    data: { ...data, id, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}

/** 开始处理：置 PROCESSING，可带责任人 / 备注。 */
export async function processReconciliationDiff(
  id: Id,
  data: ReconciliationDiffUpsertPayload
): Promise<void> {
  await request({
    url: `${RECON_URL}/${idPath(id)}/process`,
    method: 'post',
    data: { ...data, id, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}

/** 关闭差异：处理结论 closeReason 必填，只有 CLOSED 才从清单消失。 */
export async function closeReconciliationDiff(
  id: Id,
  data: ReconciliationDiffUpsertPayload
): Promise<void> {
  await request({
    url: `${RECON_URL}/${idPath(id)}/close`,
    method: 'post',
    data: { ...data, id, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}

// ---------------------------------------------------------------- 动作码守卫

const CLOSE_ACTIONS: MonthCloseActionCode[] = ['VIEW', 'SUBMIT', 'REVIEW', 'RUN', 'CANCEL', 'REOPEN']
const RECON_ACTIONS: ReconciliationActionCode[] = ['VIEW', 'EDIT', 'PROCESS', 'CLOSE']

/** 只保留后端下发且前端已实现的动作码，未知码忽略（不自算状态机）。 */
export function filterCloseActions(actions?: string[]): MonthCloseActionCode[] {
  return (actions ?? []).filter((code): code is MonthCloseActionCode =>
    CLOSE_ACTIONS.includes(code as MonthCloseActionCode)
  )
}

export function filterReconActions(actions?: string[]): ReconciliationActionCode[] {
  return (actions ?? []).filter((code): code is ReconciliationActionCode =>
    RECON_ACTIONS.includes(code as ReconciliationActionCode)
  )
}

// ---------------------------------------------------------------- 版本冲突判定

/** 结账批次版本冲突判定（HTTP/业务码 409 或「已被他人修改」文案）。 */
export function isMonthCloseVersionConflict(error: unknown): boolean {
  const normalized = normalizeError(error)
  if (normalized.httpStatus === 409 || normalized.code === '409') {
    return true
  }
  return normalized.message.includes('已被他人修改') || normalized.message.includes('并发冲突')
}

/** 对账差异版本冲突判定。 */
export function isReconciliationVersionConflict(error: unknown): boolean {
  const normalized = normalizeError(error)
  if (normalized.httpStatus === 409 || normalized.code === '409') {
    return true
  }
  return normalized.message.includes('已被他人修改') || normalized.message.includes('并发冲突')
}
