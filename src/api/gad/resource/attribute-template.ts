import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  AttributeTemplateQuery,
  AttributeTemplateStatusPayload,
  AttributeTemplateUpsertPayload,
  AttributeTemplateVO
} from '@/types/gad/resource/attribute-template'

/**
 * GAD-03 资源属性模板 API（`/gad/resource/attribute-template`）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /、PUT /{id}、POST /{id}/status；
 * - 所有写接口声明 Idempotency-Key，每次请求生成新 UUID；
 * - GROUP 级模板 companyId 必须为空，COMPANY 级必须指定可写公司。
 */

const BASE_URL = '/gad/resource/attribute-template'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function trimText(value?: string | null): string | null {
  const text = (value ?? '').trim()
  return text === '' ? null : text
}

function optionalCompany(companyId?: Id | null): string | undefined {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  return value === '' ? undefined : value
}

function requireCompany(companyId?: Id | null): string {
  const value = optionalCompany(companyId)
  if (value === undefined) {
    throw new Error('缺少公司上下文，公司级属性模板必须指定公司ID')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-resource-attr-template-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listAttributeTemplates(
  query: AttributeTemplateQuery
): Promise<PageResult<AttributeTemplateVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      companyId: optionalCompany(query.companyId),
      scopeType: trimText(query.scopeType) ?? undefined,
      status: trimText(query.status) ?? undefined,
      keyword: trimText(query.keyword) ?? undefined
    }
  })
  return normalizePage<AttributeTemplateVO>(unwrapResponse<unknown>(response))
}

export async function getAttributeTemplate(id: Id, companyId?: Id | null): Promise<AttributeTemplateVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: optionalCompany(companyId) }
  })
  return unwrapResponse<AttributeTemplateVO>(response)
}

// ---------------------------------------------------------------- 维护

export async function createAttributeTemplate(data: AttributeTemplateUpsertPayload): Promise<string> {
  const scopeType = data.scopeType
  const companyId = scopeType === 'COMPANY' ? requireCompany(data.companyId) : null
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      templateCode: (data.templateCode ?? '').trim(),
      templateName: (data.templateName ?? '').trim(),
      scopeType,
      companyId,
      description: trimText(data.description)
    },
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateAttributeTemplate(
  id: Id,
  data: AttributeTemplateUpsertPayload
): Promise<void> {
  const scopeType = data.scopeType
  const companyId = scopeType === 'COMPANY' ? requireCompany(data.companyId) : null
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: {
      templateCode: (data.templateCode ?? '').trim(),
      templateName: (data.templateName ?? '').trim(),
      scopeType,
      companyId,
      description: trimText(data.description)
    },
    headers: idempotentHeaders()
  })
}

export async function changeAttributeTemplateStatus(
  id: Id,
  data: AttributeTemplateStatusPayload,
  companyId?: Id | null
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/status`,
    method: 'post',
    params: { companyId: optionalCompany(companyId) },
    data: {
      targetStatus: data.targetStatus,
      changeReason: trimText(data.changeReason)
    },
    headers: idempotentHeaders()
  })
}
