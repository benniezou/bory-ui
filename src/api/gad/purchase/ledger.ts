import request from '@/utils/request'

import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type {
  FinanceSyncLog,
  FinanceSyncType,
  LedgerPage,
  LedgerQueryParams,
  LedgerSummary,
  PurchaseLedgerRow
} from '@/types/gad/purchase/ledger'
import type { Id } from '@/types/gad/purchase/ledger'

/**
 * GAD-02.1.8 采购账务台账 API（后端 `SupplyLedgerController` + `SupplyFinanceSyncController`）。
 *
 * 合同要点（逐个对齐 Controller 签名）：
 * - `GET /gad/supply/ledger/list`、`GET /gad/supply/ledger/summary`：查询对象 `LedgerQuery` 平铺
 *   query 参数，权限 `gad:supply:ledger:list`；列表返回 `TableDataInfo`（rows/total）；
 * - `GET /gad/supply/ledger/{executionId}?companyId=`：行详情按**执行单 ID** 回溯，
 *   权限 `gad:supply:ledger:query`（与列表权限码不同，需单独兜权限）；
 * - 台账**没有任何写端点**，本文件也不提供；发票/同步各自是独立单据接口；
 * - 财务同步只追加 `gad_finance_sync_log` 留痕，不调用 FMS、不生成凭证、不改业务状态；
 * - 手动同步 `POST /gad/supply/finance-sync` 与按发票同步均为 `@RequestParam` 传参 +
 *   `Idempotency-Key` 头，重复提交返回首次结果（`replayed` 标记）。
 */

const LEDGER_BASE = '/gad/supply/ledger'
const SYNC_BASE = '/gad/supply/finance-sync'

/** 后端 `HistoryMaxLimit = 100`、`PAGE_MAX_SIZE = 200`，前端夹住避免静默截断 */
const HISTORY_DEFAULT_LIMIT = 20
const HISTORY_MAX_LIMIT = 100

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').toString().trim()
  if (value === '') {
    throw new Error('缺少公司上下文，采购台账必须按公司隔离查询')
  }
  return value
}

/** 写操作幂等键：浏览器非安全上下文没有 `randomUUID` 时退回时间戳串 */
function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-lg-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

/** `LedgerQuery` 是基本类型字段，null/空串一律不下发，防止服务端 trim 后误判 */
function cleanParams(params: LedgerQueryParams): Record<string, unknown> {
  const out: Record<string, unknown> = {
    companyId: requireCompany(params.companyId),
    pageNum: params.pageNum,
    pageSize: params.pageSize
  }
  const optional = [
    'keyword',
    'periodKey',
    'startPeriod',
    'endPeriod',
    'supplierId',
    'executorId',
    'executionType',
    'currencyCode'
  ] as const
  optional.forEach((key) => {
    const value = params[key]
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      out[key] = String(value).trim()
    }
  })
  if (params.uninvoicedOnly) {
    out.uninvoicedOnly = 1
  }
  return out
}

// ---------------------------------------------------------------- 台账（只读）

export async function listLedgerRows(params: LedgerQueryParams): Promise<LedgerPage> {
  const response = await request({
    url: `${LEDGER_BASE}/list`,
    method: 'get',
    params: cleanParams(params)
  })
  return normalizePage<PurchaseLedgerRow>(unwrapResponse<unknown>(response))
}

/** 汇总按币种分块返回，前端不得再自行相加 */
export async function getLedgerSummary(params: LedgerQueryParams): Promise<LedgerSummary> {
  const response = await request({
    url: `${LEDGER_BASE}/summary`,
    method: 'get',
    params: cleanParams(params)
  })
  return unwrapResponse<LedgerSummary>(response)
}

/** 行详情按执行单号回溯：路径参数是 executionId，不是台账自增键 */
export async function getLedgerDetail(companyId: Id, executionId: Id): Promise<PurchaseLedgerRow> {
  const response = await request({
    url: `${LEDGER_BASE}/${idPath(executionId)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<PurchaseLedgerRow>(response)
}

// ---------------------------------------------------------------- 财务同步（只读历史）

export async function listFinanceSyncHistory(
  companyId: Id,
  limit?: number
): Promise<FinanceSyncLog[]> {
  const safeLimit = Math.min(Math.max(limit ?? HISTORY_DEFAULT_LIMIT, 1), HISTORY_MAX_LIMIT)
  const response = await request({
    url: `${SYNC_BASE}/history`,
    method: 'get',
    params: { companyId: requireCompany(companyId), limit: safeLimit }
  })
  return normalizeRows<FinanceSyncLog>(unwrapResponse<unknown>(response))
}

/** 某期间某类型的最后一次同步结果；无记录时后端返回 null（缺失 ≠ 失败） */
export async function getLatestFinanceSync(
  companyId: Id,
  syncType: FinanceSyncType,
  periodKey?: string
): Promise<FinanceSyncLog | null> {
  const response = await request({
    url: `${SYNC_BASE}/latest`,
    method: 'get',
    params: {
      companyId: requireCompany(companyId),
      syncType,
      ...(periodKey && periodKey.trim() !== '' ? { periodKey: periodKey.trim() } : {})
    }
  })
  const value = unwrapResponse<unknown>(response)
  return value && typeof value === 'object' ? (value as FinanceSyncLog) : null
}

// ---------------------------------------------------------------- 财务同步（手动触发）

export interface FinanceSyncRunParams {
  companyId: Id
  syncType: FinanceSyncType
  /** yyyyMM；留空由服务端按当前期间归集 */
  periodKey?: string
  remark?: string
}

export async function runFinanceSync(params: FinanceSyncRunParams): Promise<FinanceSyncLog> {
  const response = await request({
    url: SYNC_BASE,
    method: 'post',
    params: {
      companyId: requireCompany(params.companyId),
      syncType: params.syncType,
      ...(params.periodKey && params.periodKey.trim() !== ''
        ? { periodKey: params.periodKey.trim() }
        : {}),
      ...(params.remark && params.remark.trim() !== '' ? { remark: params.remark.trim() } : {})
    },
    headers: idempotentHeaders()
  })
  return unwrapResponse<FinanceSyncLog>(response)
}

/** 单张发票推送财务：只追加日志，同步失败不改变发票登记本身 */
export async function syncInvoiceToFinance(
  invoiceId: Id,
  companyId: Id,
  remark?: string
): Promise<FinanceSyncLog> {
  const response = await request({
    url: `${SYNC_BASE}/invoice/${idPath(invoiceId)}/sync`,
    method: 'post',
    params: {
      companyId: requireCompany(companyId),
      ...(remark && remark.trim() !== '' ? { remark: remark.trim() } : {})
    },
    headers: idempotentHeaders()
  })
  return unwrapResponse<FinanceSyncLog>(response)
}

// ---------------------------------------------------------------- 错误判定

/** 版本冲突（并发修改）：后端文案「已被他人修改」，HTTP 409 或业务码 409 均算 */
export function isLedgerVersionConflict(error: unknown): boolean {
  const normalized = normalizeError(error)
  if (normalized.httpStatus === 409 || normalized.code === '409') {
    return true
  }
  return normalized.message.includes('已被他人修改') || normalized.message.includes('并发冲突')
}

/** 期间已结账（AC8-E04）：登记/更正/作废都会被服务端拒绝 */
export function isPeriodClosedError(error: unknown): boolean {
  return normalizeError(error).message.includes('已结账')
}
