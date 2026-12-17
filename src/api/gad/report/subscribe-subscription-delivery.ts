import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  ReportSubscriptionDeliveryActionPayload,
  ReportSubscriptionDeliveryCreatePayload,
  ReportSubscriptionDeliveryQuery,
  ReportSubscriptionDeliveryVO
} from '@/types/gad/report/subscribe-subscription-delivery'

/** GAD-11 报表订阅发送记录 API（`/gad/report/subscription-delivery`），写接口强制携带 Idempotency-Key。 */

const BASE_URL = '/gad/report/subscription-delivery'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，订阅发送记录必须按公司隔离')
  }
  return value
}

function trimToNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-report-delivery-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

export async function listReportSubscriptionDeliveries(
  query: ReportSubscriptionDeliveryQuery
): Promise<PageResult<ReportSubscriptionDeliveryVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      subscriptionId: trimToNull(query.subscriptionId) ?? undefined,
      reportRunId: trimToNull(query.reportRunId) ?? undefined,
      deliveryChannel: trimToNull(query.deliveryChannel) ?? undefined,
      deliveryStatus: trimToNull(query.deliveryStatus) ?? undefined,
      keyword: trimToNull(query.keyword) ?? undefined
    }
  })
  return normalizePage<ReportSubscriptionDeliveryVO>(unwrapResponse<unknown>(response))
}

export async function getReportSubscriptionDelivery(
  id: Id,
  companyId: Id
): Promise<ReportSubscriptionDeliveryVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ReportSubscriptionDeliveryVO>(response)
}

export async function createReportSubscriptionDelivery(
  data: ReportSubscriptionDeliveryCreatePayload
): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      companyId: requireCompany(data.companyId),
      subscriptionId: data.subscriptionId.trim(),
      reportRunId: trimToNull(data.reportRunId),
      deliveryChannel: data.deliveryChannel,
      recipientSnapshot: data.recipientSnapshot.trim(),
      reason: trimToNull(data.reason)
    },
    headers: idempotentHeaders()
  })
  return unwrapResponse<string>(response)
}

export async function sendReportSubscriptionDelivery(
  id: Id,
  companyId: Id,
  payload?: ReportSubscriptionDeliveryActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/send`,
    method: 'post',
    params: {
      companyId: requireCompany(companyId),
      reason: trimToNull(payload?.reason) ?? undefined
    },
    headers: idempotentHeaders()
  })
}

export async function completeReportSubscriptionDelivery(
  id: Id,
  companyId: Id,
  payload?: ReportSubscriptionDeliveryActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/complete`,
    method: 'post',
    params: {
      companyId: requireCompany(companyId),
      reason: trimToNull(payload?.reason) ?? undefined
    },
    headers: idempotentHeaders()
  })
}

export async function failReportSubscriptionDelivery(
  id: Id,
  companyId: Id,
  payload: ReportSubscriptionDeliveryActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/fail`,
    method: 'post',
    params: {
      companyId: requireCompany(companyId),
      errorMessage: trimToNull(payload.errorMessage) ?? undefined,
      reason: trimToNull(payload.reason) ?? undefined
    },
    headers: idempotentHeaders()
  })
}
