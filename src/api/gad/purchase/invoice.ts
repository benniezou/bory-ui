import request from '@/utils/request'

import { normalizeError } from '@/utils/gad/common/error-normalizer'
import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  InvoicePage,
  InvoiceQueryParams,
  InvoiceUpsertPayload,
  SupplyInvoice
} from '@/types/gad/purchase/invoice'
import type { Id } from '@/types/gad/purchase/ledger'

/**
 * GAD-02.1.8 §7 行政采购发票登记 API（后端 `SupplyInvoiceController`，基路径 `/gad/supply/invoice`）。
 *
 * 合同要点：
 * - `GET /list`（`InvoiceQuery` 平铺 query，权限 `gad:supply:ledger:list`）、
 *   `GET /{id}?companyId=`（权限 `gad:supply:ledger:query`）；
 * - `POST /`、`PUT /{id}`、`DELETE /{id}?companyId=&version=` 均要求 `Idempotency-Key`，
 *   权限统一 `gad:supply:ledger:invoice`，并各自带 `@RepeatSubmit`；
 * - 更正必传列表返回的 `version`（乐观锁 CAS）；改票号/开票日期必须带更正说明，服务端强校验；
 * - 作废是逻辑删除，仅手工登记 + 未结账期间可作废；`FMS_SYNC` 渠道一律由财务侧红冲；
 * - 去重键 `(supplierId, invoiceNo, invoiceDate)` 服务端强制，前端不做兜底改写。
 */

const BASE_URL = '/gad/supply/invoice'

function idPath(id: Id): string {
  return encodeURIComponent(id)
}

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').toString().trim()
  if (value === '') {
    throw new Error('缺少公司上下文，发票登记必须按公司隔离查询')
  }
  return value
}

function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-inv-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

function invoiceParams(query: InvoiceQueryParams): Record<string, unknown> {
  const out: Record<string, unknown> = {
    companyId: requireCompany(query.companyId),
    pageNum: query.pageNum,
    pageSize: query.pageSize
  }
  const optional = ['keyword', 'supplierId', 'periodKey', 'startDate', 'endDate', 'registerChannel'] as const
  optional.forEach((key) => {
    const value = query[key]
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      out[key] = String(value).trim()
    }
  })
  if (query.duplicateOnly) {
    out.duplicateOnly = 1
  }
  return out
}

export async function listInvoices(query: InvoiceQueryParams): Promise<InvoicePage> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: invoiceParams(query)
  })
  return normalizePage<SupplyInvoice>(unwrapResponse<unknown>(response))
}

export async function getInvoice(id: Id, companyId: Id): Promise<SupplyInvoice> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<SupplyInvoice>(response)
}

// ---------------------------------------------------------------- 登记 / 更正 / 作废

/** 登记：返回新建发票 ID（`AjaxResult.success(id)`） */
export async function registerInvoice(data: InvoiceUpsertPayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, id: undefined, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

/** 更正：`id` 走路径参数，body 必带列表返回的 `version` */
export async function updateInvoice(id: Id, data: InvoiceUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: { ...data, id, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}

/** 作废：`companyId` + `version` 为 `@RequestParam`，后端不接受自定义作废原因字段 */
export async function removeInvoice(
  id: Id,
  companyId: Id,
  version: number
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'delete',
    params: { companyId: requireCompany(companyId), version },
    headers: idempotentHeaders()
  })
}

// ---------------------------------------------------------------- 错误判定

/** 乐观锁冲突：命中后须刷新列表并提示「已被他人修改，已刷新，请确认后重试」 */
export function isInvoiceVersionConflict(error: unknown): boolean {
  const normalized = normalizeError(error)
  if (normalized.httpStatus === 409 || normalized.code === '409') {
    return true
  }
  return normalized.message.includes('已被他人修改') || normalized.message.includes('并发冲突')
}

/** 重复登记（精确命中去重键）：后端文案「该供应商同票号同开票日期的发票已登记」 */
export function isInvoiceDuplicateError(error: unknown): boolean {
  return normalizeError(error).message.includes('已登记')
}

/** 疑似重复提示文案：同票号不同开票日，服务端只标记不拦截，交人工确认 */
export function duplicateHint(row: SupplyInvoice): string {
  const origin = row.duplicateOfInvoiceNo || row.duplicateOfId || '原票'
  return `同票号不同开票日期，疑似与 ${origin} 重复，请人工确认`
}
