import type { AjaxResult } from '@/types'
import request from '@/utils/request'
import type { DashboardSummary } from '@/types/api/gad/eam/overview/dashboard'

/** 工作台汇总（状态分布/健康率/MTBF/MTTR/预警/趋势/车间统计/待办） */
export function getDashboardSummary(): Promise<AjaxResult<DashboardSummary>> {
  return request({ url: '/eam/dashboard/summary', method: 'get' })
}
