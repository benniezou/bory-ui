import type { AjaxResult } from '@/types'
import type { FmsDashboardSummary } from '@/types/api/fms/gl'
import request from '@/utils/request'

export function getWorkbenchSummary(periodId?: string): Promise<AjaxResult<FmsDashboardSummary>> {
  return request({ url: '/fms/workbench/summary', method: 'get', params: { periodId } })
}
