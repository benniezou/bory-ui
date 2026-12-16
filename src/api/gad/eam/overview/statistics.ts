import type { AjaxResult } from '@/types'
import request from '@/utils/request'
import type { StatisticsQuery, StatisticsSummary } from '@/types/api/gad/eam/overview/statistics'

/** 统计页汇总（日期区间缺省近 12 个月） */
export function getStatisticsSummary(query: StatisticsQuery): Promise<AjaxResult<StatisticsSummary>> {
  return request({ url: '/eam/statistics/summary', method: 'get', params: query })
}
