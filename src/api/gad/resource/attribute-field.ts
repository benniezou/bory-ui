import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  AttributeFieldQuery,
  AttributeFieldStatusPayload,
  AttributeFieldUpsertPayload,
  AttributeFieldVO
} from '@/types/gad/resource/attribute-field'

/**
 * GAD-03 属性模板字段 API（`/gad/resource/attribute-field`）。
 *
 * - 覆盖端点：GET /list、GET /{id}、POST /、PUT /{id}、POST /{id}/status；
 * - 列表必须携带 templateId；写接口均声明 Idempotency-Key，每次请求生成新 UUID。
 */

const BASE_URL = '/gad/resource/attribute-field'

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

function requireTemplateId(templateId?: Id | null): string {
  const value = templateId === null || templateId === undefined ? '' : String(templateId).trim()
  if (value === '') {
    throw new Error('缺少属性模板ID，请先选择属性模板')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoObj = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID()
  }
  return `gad-resource-attr-field-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

// ---------------------------------------------------------------- 查询

export async function listAttributeFields(
  query: AttributeFieldQuery
): Promise<PageResult<AttributeFieldVO>> {
  const templateId = requireTemplateId(query.templateId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      templateId,
      companyId: optionalCompany(query.companyId),
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      fieldType: trimText(query.fieldType) ?? undefined,
      status: trimText(query.status) ?? undefined,
      keyword: trimText(query.keyword) ?? undefined
    }
  })
  return normalizePage<AttributeFieldVO>(unwrapResponse<unknown>(response))
}

export async function getAttributeField(id: Id): Promise<AttributeFieldVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get'
  })
  return unwrapResponse<AttributeFieldVO>(response)
}

// ---------------------------------------------------------------- 维护

export async function createAttributeField(data: AttributeFieldUpsertPayload): Promise<string> {
  const templateId = requireTemplateId(data.templateId)
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: {
      templateId,
      fieldCode: (data.fieldCode ?? '').trim(),
      fieldName: (data.fieldName ?? '').trim(),
      fieldType: trimText(data.fieldType),
      unitCode: trimText(data.unitCode),
      optionConfig: trimText(data.optionConfig),
      validationConfig: trimText(data.validationConfig),
      defaultValue: trimText(data.defaultValue),
      isRequired: data.isRequired ?? 0,
      isSearchable: data.isSearchable ?? 0,
      isVisible: data.isVisible ?? 1,
      sortOrder: data.sortOrder ?? 0
    },
    headers: idempotentHeaders()
  })
  const created = unwrapResponse<string | number | null>(response)
  return created === null || created === undefined ? '' : String(created)
}

export async function updateAttributeField(
  id: Id,
  data: AttributeFieldUpsertPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data: {
      templateId: trimText(data.templateId),
      fieldCode: (data.fieldCode ?? '').trim(),
      fieldName: (data.fieldName ?? '').trim(),
      fieldType: trimText(data.fieldType),
      unitCode: trimText(data.unitCode),
      optionConfig: trimText(data.optionConfig),
      validationConfig: trimText(data.validationConfig),
      defaultValue: trimText(data.defaultValue),
      isRequired: data.isRequired ?? 0,
      isSearchable: data.isSearchable ?? 0,
      isVisible: data.isVisible ?? 1,
      sortOrder: data.sortOrder ?? 0
    },
    headers: idempotentHeaders()
  })
}

export async function changeAttributeFieldStatus(
  id: Id,
  data: AttributeFieldStatusPayload
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/status`,
    method: 'post',
    data: {
      targetStatus: data.targetStatus,
      changeReason: trimText(data.changeReason)
    },
    headers: idempotentHeaders()
  })
}
