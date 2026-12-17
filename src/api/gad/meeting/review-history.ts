import request from '@/utils/request'

import { normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type { ReviewHistoryQuery, ReviewHistoryVO } from '@/types/gad/meeting/review-history'

/**
 * GAD-04 会议管理 - 会议审批/复核历史 API（`MeetingReviewHistoryController`，基路径 `/gad/meeting/review-history`）。
 *
 * - 仅只读查询 `GET /list`，公司隔离；按业务ID查询时必须同时指定 businessType；
 * - 返回非分页全量列表（AjaxResult.success(List)），按 businessType、businessId、reviewSequence、reviewedAt、id 排序；
 * - 无写接口，不携带 Idempotency-Key。
 */

const BASE_URL = '/gad/meeting/review-history'

type Id = string | number

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，审核历史必须指定公司ID')
  }
  return value
}

function optionalId(value?: Id | null): string | undefined {
  if (value === null || value === undefined) return undefined
  const text = String(value).trim()
  return text === '' ? undefined : text
}

export async function listReviewHistories(query: ReviewHistoryQuery): Promise<ReviewHistoryVO[]> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      businessType: query.businessType?.trim() || undefined,
      businessId: optionalId(query.businessId)
    }
  })
  return normalizeRows<ReviewHistoryVO>(unwrapResponse<unknown>(response))
}
