import request from '@/utils/request'

import { unwrapResponse } from '@/utils/gad/common/response'
import type { VisitorStatsQueryParams, VisitorStatsVO } from '@/types/gad/visitor/stats'

/**
 * GAD-05 访客管理 - 访客统计 API（后端 `GET /gad/visitor/stats/overview`）。
 *
 * 契约要点：
 * - query: companyId（必传）、dateFrom/dateTo（yyyy-MM-dd，可选，缺省后端默认近 30 天）；
 * - 返回 VisitorStatsVO：计数字段均为 string，展示直接使用。
 */

const BASE_URL = '/gad/visitor/stats'

function requireCompany(companyId?: string): string {
  const value = (companyId ?? '').trim()
  if (value === '') {
    throw new Error('缺少公司上下文，访客统计必须按公司隔离查询')
  }
  return value
}

export async function getVisitorStats(query: VisitorStatsQueryParams): Promise<VisitorStatsVO> {
  const response = await request({
    url: `${BASE_URL}/overview`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      dateFrom: query.dateFrom,
      dateTo: query.dateTo
    }
  })
  return unwrapResponse<VisitorStatsVO>(response)
}
