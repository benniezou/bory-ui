import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type {
  Id,
  ItemQuotation,
  ItemSupplierLinkage,
  LinkageActionCode,
  LinkageUpdatePayload,
  LinkageUpsertPayload,
  LinkageStatus,
  QuotationUpsertPayload
} from '@/types/gad/purchase/supplier'

/**
 * GAD-02.1.2 物品供应商关联 + 报价 API（后端 `SupplyItemSupplierController`，
 * 基路径 `/gad/supply/item-supplier`）。
 *
 * 契约要点：
 * - 关联表无 version_no：状态动作只传 companyId，服务端原子 CAS，0 行即状态冲突；
 * - 报价只追加：无改价端点；作废走 `/quotation/{id}/void`（逻辑删除，原因入流转日志）；
 * - `/options` 仅返回 ACTIVE 关联（SV-E07），默认/优选排前；
 * - 写接口带 `Idempotency-Key` 请求头。
 */

const BASE_URL = '/gad/supply/item-supplier'

function requireCompany(companyId?: Id): Id {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，供货关联必须按公司隔离查询')
  }
  return value
}

function newIdempotencyKey(): string {
  const subtle = (globalThis as { crypto?: Crypto }).crypto
  if (subtle && typeof subtle.randomUUID === 'function') {
    return subtle.randomUUID()
  }
  return `gad-is-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 关联

export async function listLinkages(params: {
  companyId: Id
  itemId?: Id
  status?: LinkageStatus | ''
  keyword?: string
  pageNum: number
  pageSize: number
}): Promise<{ rows: ItemSupplierLinkage[]; total: number }> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: { ...params, companyId: requireCompany(params.companyId) }
  })
  return normalizePage<ItemSupplierLinkage>(unwrapResponse<unknown>(response))
}

/** 请购选供应商下拉：仅 ACTIVE 合作中（SV-E07） */
export async function listLinkageOptions(companyId: Id, itemId: Id): Promise<ItemSupplierLinkage[]> {
  const response = await request({
    url: `${BASE_URL}/options`,
    method: 'get',
    params: { companyId: requireCompany(companyId), itemId }
  })
  return normalizeRows<ItemSupplierLinkage>(unwrapResponse<unknown>(response))
}

export async function getLinkage(id: Id, companyId: Id): Promise<ItemSupplierLinkage> {
  const response = await request({
    url: `${BASE_URL}/${encodeURIComponent(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ItemSupplierLinkage>(response)
}

/** 建档动作内嵌 availableActions（VO 直出），列表页无需逐行补取 */
export function linkageActions(row: ItemSupplierLinkage): LinkageActionCode[] {
  return row.availableActions ?? []
}

export async function createLinkage(data: LinkageUpsertPayload): Promise<Id> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

export async function updateLinkage(id: Id, data: LinkageUpdatePayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${encodeURIComponent(id)}`,
    method: 'put',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
}

async function postAction(
  id: Id,
  action: string,
  params: Record<string, string | number | undefined>
): Promise<void> {
  await request({
    url: `${BASE_URL}/${encodeURIComponent(id)}/${action}`,
    method: 'post',
    params: {
      companyId: requireCompany(String(params.companyId ?? '')),
      ...Object.fromEntries(
        Object.entries(params).filter(
          ([key, value]) => key !== 'companyId' && value !== undefined && value !== ''
        )
      )
    },
    headers: idempotentHeaders()
  })
}

/** 确认 PENDING→ACTIVE（SV-E09 确认人≠建档人，服务端校验） */
export function confirmLinkage(id: Id, companyId: Id): Promise<void> {
  return postAction(id, 'confirm', { companyId })
}

export function suspendLinkage(id: Id, companyId: Id, reason: string): Promise<void> {
  return postAction(id, 'suspend', { companyId, reason })
}

export function resumeLinkage(id: Id, companyId: Id): Promise<void> {
  return postAction(id, 'resume', { companyId })
}

/** 终止（终态，SV-E08） */
export function terminateLinkage(id: Id, companyId: Id, reason: string): Promise<void> {
  return postAction(id, 'terminate', { companyId, reason })
}

// ---------------------------------------------------------------- 报价历史

export async function listQuotations(params: {
  companyId: Id
  itemId: Id
  supplierId?: Id
  limit?: number
}): Promise<ItemQuotation[]> {
  const response = await request({
    url: `${BASE_URL}/quotation/list`,
    method: 'get',
    params: {
      companyId: requireCompany(params.companyId),
      itemId: params.itemId,
      supplierId: params.supplierId,
      limit: params.limit ?? 50
    }
  })
  return normalizeRows<ItemQuotation>(unwrapResponse<unknown>(response))
}

/** 当前有效报价（预估单价默认带出，有效期内最低价优先） */
export async function getCurrentQuotation(params: {
  companyId: Id
  itemId: Id
  supplierId?: Id
}): Promise<ItemQuotation | null> {
  const response = await request({
    url: `${BASE_URL}/quotation/current`,
    method: 'get',
    params: {
      companyId: requireCompany(params.companyId),
      itemId: params.itemId,
      supplierId: params.supplierId
    }
  })
  const value = unwrapResponse<unknown>(response)
  return value && typeof value === 'object' ? (value as ItemQuotation) : null
}

export async function createQuotation(data: QuotationUpsertPayload): Promise<Id> {
  const response = await request({
    url: `${BASE_URL}/quotation`,
    method: 'post',
    data: { ...data, companyId: requireCompany(data.companyId) },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}

/** 作废报价（逻辑删除，原因入流转日志） */
export async function voidQuotation(id: Id, companyId: Id, reason: string): Promise<void> {
  await request({
    url: `${BASE_URL}/quotation/${encodeURIComponent(id)}/void`,
    method: 'post',
    params: { companyId: requireCompany(companyId), reason },
    headers: idempotentHeaders()
  })
}

/** 报价转关联：已有记录更新并回填来源，否则新建 PENDING */
export async function convertQuotation(
  id: Id,
  companyId: Id,
  itemQtyPerSupplierUnit?: string
): Promise<Id> {
  const response = await request({
    url: `${BASE_URL}/quotation/${encodeURIComponent(id)}/convert`,
    method: 'post',
    params: {
      companyId: requireCompany(companyId),
      ...(itemQtyPerSupplierUnit ? { itemQtyPerSupplierUnit } : {})
    },
    headers: idempotentHeaders()
  })
  return unwrapResponse<Id>(response)
}
