import request from '@/utils/request'

import { normalizePage, normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  MailActionPayload,
  MailDetailVO,
  MailHandoverPayload,
  MailHandoverVO,
  MailQuery,
  MailRegisterVO,
  MailUpsertPayload
} from '@/types/gad/affair/mail'

/**
 * GAD-09 行政事务 - 邮件快递 API（`/gad/affair/mail`）。
 *
 * - 列表 `GET /list`：dateFrom/dateTo 是 createdAt 区间，后端 @DateTimeFormat 指定
 *   `yyyy-MM-dd HH:mm:ss`（空格分隔），此处保持空格格式并规范到 19 位；
 * - 登记 `POST` / 修改 `PUT /{id}` body 携带 companyId，修改仅限 REGISTERED；
 * - 动作 receive/notify/pickup/deliver 无请求体；return/cancel 请求体可空；
 * - 交接登记 `POST /{id}/handovers?companyId=`，返回交接记录 ID；`GET /{id}/handovers` 查询列表；
 * - 所有写接口强制校验 Idempotency-Key，每次调用生成新 UUID。
 */

const BASE_URL = '/gad/affair/mail'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，邮件快递必须按公司隔离')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-af-mail-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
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

function upsertBody(data: MailUpsertPayload): Record<string, unknown> {
  return {
    companyId: requireCompany(data.companyId),
    siteId: trimToNull(data.siteId),
    mailType: data.mailType.trim(),
    mailCategory: trimToNull(data.mailCategory),
    trackingNo: trimToNull(data.trackingNo),
    courierCompany: trimToNull(data.courierCompany),
    senderName: trimToNull(data.senderName),
    senderCompany: trimToNull(data.senderCompany),
    senderContact: trimToNull(data.senderContact),
    recipientEmployeeId: trimToNull(data.recipientEmployeeId),
    recipientName: data.recipientName.trim(),
    recipientDepartmentId: trimToNull(data.recipientDepartmentId),
    recipientMobile: trimToNull(data.recipientMobile),
    receivedLocationId: trimToNull(data.receivedLocationId),
    receivedAt: trimToNull(data.receivedAt),
    sentAt: trimToNull(data.sentAt),
    mailDescription: trimToNull(data.mailDescription),
    mailQuantity: data.mailQuantity ?? null,
    remark: trimToNull(data.remark)
  }
}

function actionBody(data?: MailActionPayload): Record<string, unknown> {
  return {
    reason: trimToNull(data?.reason),
    comment: trimToNull(data?.comment),
    remark: trimToNull(data?.remark)
  }
}

export async function listMails(query: MailQuery): Promise<PageResult<MailRegisterVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      mailType: query.mailType?.trim() || undefined,
      mailStatus: query.mailStatus?.trim() || undefined,
      mailCategory: query.mailCategory?.trim() || undefined,
      recipientEmployeeId: query.recipientEmployeeId?.trim() || undefined,
      keyword: query.keyword?.trim() || undefined,
      dateFrom: toSpaceDateTime(query.dateFrom),
      dateTo: toSpaceDateTime(query.dateTo)
    }
  })
  return normalizePage<MailRegisterVO>(unwrapResponse<unknown>(response))
}

export async function getMail(id: Id, companyId: Id): Promise<MailDetailVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<MailDetailVO>(response)
}

export async function createMail(data: MailUpsertPayload): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
  return unwrapResponse<string>(response)
}

export async function updateMail(id: Id, data: MailUpsertPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: upsertBody(data),
    headers: idempotentHeaders()
  })
}

export async function receiveMail(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/receive`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function notifyMail(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/notify`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function pickupMail(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/pickup`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function deliverMail(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/deliver`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function returnMail(
  id: Id,
  companyId: Id,
  data?: MailActionPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/return`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function cancelMail(id: Id, companyId: Id, data?: MailActionPayload): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: actionBody(data),
    headers: idempotentHeaders()
  })
}

export async function addMailHandover(
  id: Id,
  companyId: Id,
  data: MailHandoverPayload
): Promise<string> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/handovers`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: {
      handoverType: data.handoverType.trim(),
      fromPersonId: trimToNull(data.fromPersonId),
      fromPersonName: trimToNull(data.fromPersonName),
      toPersonId: trimToNull(data.toPersonId),
      toPersonName: data.toPersonName.trim(),
      handoverAt: trimToNull(data.handoverAt),
      handoverLocationId: trimToNull(data.handoverLocationId),
      signatureFileRelationId: trimToNull(data.signatureFileRelationId),
      handoverRemark: trimToNull(data.handoverRemark)
    },
    headers: idempotentHeaders()
  })
  return unwrapResponse<string>(response)
}

export async function listMailHandovers(id: Id, companyId: Id): Promise<MailHandoverVO[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/handovers`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return normalizeRows<MailHandoverVO>(unwrapResponse<unknown>(response))
}
