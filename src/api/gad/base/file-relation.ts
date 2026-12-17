import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type {
  FileRelationBindPayload,
  FileRelationQuery,
  FileRelationVO
} from '@/types/gad/base/file-relation'
import type { PageResult } from '@/types/gad/common/api'

/**
 * GAD-01 公共附件关联 API（`GadFileRelationController`，基路径 `/gad/base/file-relation`）。
 *
 * - 列表/详情按 companyId 隔离；绑定/解绑写接口带新鲜 Idempotency-Key；
 * - 绑定按 (业务对象, fileId, fileVersion) 唯一去重，fileVersion 缺省 1、isCover 缺省 0；
 * - 解绑仅 ACTIVE 可操作，置 INACTIVE 并保留记录，reason 走 query 参数选填。
 */

const BASE_URL = '/gad/base/file-relation'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，附件关联必须按公司隔离操作')
  }
  return value
}

function newIdempotencyKey(): string {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `gad-bfile-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function idempotentHeaders(): Record<string, string> {
  return { 'Idempotency-Key': newIdempotencyKey() }
}

function toId(value: Id | null | undefined): string {
  return value === null || value === undefined ? '' : String(value)
}

// ---------------------------------------------------------------- 查询

export async function listFileRelations(
  query: FileRelationQuery
): Promise<PageResult<FileRelationVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      businessDomain: query.businessDomain?.trim() || undefined,
      businessType: query.businessType?.trim() || undefined,
      businessId: query.businessId?.trim() || undefined,
      fileCategory: query.fileCategory?.trim() || undefined,
      relationStatus: query.relationStatus?.trim() || undefined
    }
  })
  return normalizePage<FileRelationVO>(unwrapResponse<unknown>(response))
}

export async function getFileRelation(id: Id, companyId: Id): Promise<FileRelationVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<FileRelationVO>(response)
}

// ---------------------------------------------------------------- 写入

export async function bindFileRelations(data: FileRelationBindPayload): Promise<string> {
  const companyId = requireCompany(data.companyId)
  const response = await request({
    url: `${BASE_URL}/bind`,
    method: 'post',
    data: {
      companyId,
      businessDomain: data.businessDomain.trim(),
      businessType: data.businessType.trim(),
      businessId: data.businessId.trim(),
      files: data.files.map((item) => ({
        fileId: item.fileId.trim(),
        fileCategory: item.fileCategory.trim(),
        fileName: item.fileName.trim(),
        fileExtension: item.fileExtension?.trim() || null,
        mimeType: item.mimeType?.trim() || null,
        fileSize: item.fileSize === undefined ? null : item.fileSize,
        fileVersion: item.fileVersion ?? 1,
        isCover: item.isCover ?? 0
      }))
    },
    headers: idempotentHeaders()
  })
  return toId(unwrapResponse<Id | number>(response))
}

export async function unbindFileRelation(
  id: Id,
  companyId: Id,
  reason?: string
): Promise<void> {
  const text = reason?.trim() ?? ''
  await request({
    url: `${BASE_URL}/${idPath(id)}/unbind`,
    method: 'post',
    params: {
      companyId: requireCompany(companyId),
      reason: text === '' ? undefined : text
    },
    headers: idempotentHeaders()
  })
}
