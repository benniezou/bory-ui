import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type { ResourceBatchQuery, ResourceBatchVO } from '@/types/gad/resource/batch'

/**
 * GAD-03 资源批次 API（`/gad/resource/batch`）。
 *
 * - 覆盖端点：GET /list、GET /{id}（只读查询，无写入动作）；
 * - 所有端点要求公司上下文。
 */

const BASE_URL = '/gad/resource/batch'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function trimText(value?: string | null): string | null {
  const text = (value ?? '').trim()
  return text === '' ? null : text
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，请先选择公司')
  }
  return value
}

function optionalCompany(companyId?: Id | null): string | undefined {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  return value === '' ? undefined : value
}

export async function listResourceBatches(query: ResourceBatchQuery): Promise<PageResult<ResourceBatchVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      resourceId: trimText(query.resourceId) ?? undefined,
      keyword: trimText(query.keyword) ?? undefined
    }
  })
  return normalizePage<ResourceBatchVO>(unwrapResponse<unknown>(response))
}

export async function getResourceBatch(id: Id, companyId?: Id | null): Promise<ResourceBatchVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: optionalCompany(companyId) }
  })
  return unwrapResponse<ResourceBatchVO>(response)
}
