import type { AjaxResult } from '@/types'
import type { DashboardSummary } from '@/types/api/fms/gl'
import request from '@/utils/request'

export function getWorkbenchSummary(periodId?: string): Promise<AjaxResult<DashboardSummary>> {
  return request({ url: '/fms/workbench/summary', method: 'get', params: { periodId } })
}
