import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type {
  BusinessHistoryQuery,
  BusinessHistoryVO
} from '@/types/gad/canteen/business-history'

/**
 * GAD-07.11 餐厅业务历史 API（`CanteenBusinessHistoryController`，基路径 `/gad/canteen/business-history`）。
 *
 * - 只读查询：列表与详情均按 companyId 隔离；
 * - 无写接口、无 Idempotency-Key；时间查询参数由空格分隔转为 ISO `T` 分隔。
 */

const BASE_URL = '/gad/canteen/business-history'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，餐厅业务历史必须按公司隔离查询')
  }
  return value
}

function queryId(value?: Id | null): string | undefined {
  const trimmed = value === null || value === undefined ? '' : String(value).trim()
  return trimmed === '' ? undefined : trimmed
}

function toQueryDateTime(value?: string | null): string | undefined {
  const trimmed = value === null || value === undefined ? '' : String(value).trim()
  return trimmed === '' ? undefined : trimmed.replace(' ', 'T')
}

export async function listBusinessHistories(
  query: BusinessHistoryQuery
): Promise<PageResult<BusinessHistoryVO>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      businessType: query.businessType?.trim() || undefined,
      businessId: queryId(query.businessId),
      changeType: query.changeType?.trim() || undefined,
      operatorId: queryId(query.operatorId),
      operatedFrom: toQueryDateTime(query.operatedFrom),
      operatedTo: toQueryDateTime(query.operatedTo)
    }
  })
  return normalizePage<BusinessHistoryVO>(unwrapResponse<unknown>(response))
}

export async function getBusinessHistory(id: Id, companyId: Id): Promise<BusinessHistoryVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<BusinessHistoryVO>(response)
}
