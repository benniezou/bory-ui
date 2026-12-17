import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  ResourceImportBatchCreatePayload,
  ResourceImportBatchDetailVO,
  ResourceImportBatchQuery,
  ResourceImportBatchVO,
  ResourceImportLinePayload
} from '@/types/gad/resource/import-batch'
import type { PageResult } from '@/types/gad/common/api'

const BASE_URL = '/gad/resource/import-batch'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，导入批次必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-res-imp-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function toId(value: Id | null | undefined): string {
  return value === null || value === undefined ? '' : String(value)
}

function trimOrNull(value?: string | null): string | null {
  if (value === null || value === undefined) return null
  const text = value.trim()
  return text === '' ? null : text
}

function idOrNull(value?: Id | null): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text === '' ? null : text
}

function buildLineBody(line: ResourceImportLinePayload): Record<string, unknown> {
  return {
    rowNo: line.rowNo,
    idempotencyKey: line.idempotencyKey.trim(),
    originalRecordKey: trimOrNull(line.originalRecordKey),
    rawData: line.rawData.trim(),
    normalizedData: trimOrNull(line.normalizedData),
    validationResult: trimOrNull(line.validationResult),
    errorMessage: trimOrNull(line.errorMessage)
  }
}

export async function listImportBatches(
  query: ResourceImportBatchQuery
): Promise<PageResult<ResourceImportBatchVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      importType: query.importType || undefined,
      status: query.status || undefined,
      keyword: trimOrNull(query.keyword) ?? undefined,
      pageNum: query.pageNum,
      pageSize: query.pageSize
    }
  })
  return normalizePage<ResourceImportBatchVO>(unwrapResponse<unknown>(response))
}

export async function getImportBatch(
  id: Id,
  companyId: Id
): Promise<ResourceImportBatchDetailVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<ResourceImportBatchDetailVO>(response)
}

export async function createImportBatch(data: ResourceImportBatchCreatePayload): Promise<string> {
  const body: Record<string, unknown> = {
    companyId: requireCompany(data.companyId),
    importType: data.importType,
    fileName: data.fileName.trim(),
    fileRelationId: idOrNull(data.fileRelationId),
    fileHash: trimOrNull(data.fileHash)
  }
  if (data.lines !== undefined) {
    body.lines = data.lines.map(buildLineBody)
  }
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data: body,
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | null>(response))
}

export async function replaceImportLines(
  id: Id,
  companyId: Id,
  lines: ResourceImportLinePayload[]
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/lines`,
    method: 'put',
    params: { companyId: requireCompany(companyId) },
    data: { lines: lines.map(buildLineBody) },
    headers: idempotentHeaders()
  })
}

export async function precheckImportBatch(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/precheck`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function confirmImportBatch(id: Id, companyId: Id): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/confirm`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    headers: idempotentHeaders()
  })
}

export async function cancelImportBatch(id: Id, companyId: Id, reason?: string): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}/cancel`,
    method: 'post',
    params: { companyId: requireCompany(companyId) },
    data: { reason: trimOrNull(reason) },
    headers: idempotentHeaders()
  })
}
