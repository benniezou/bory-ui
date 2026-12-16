import type { AjaxResult } from '@/types'
import request from '@/utils/request'
import type { WorkbenchOverview } from '@/types/api/qms'

/** 质量工作台总览 */
export function getWorkbenchOverview(): Promise<AjaxResult<WorkbenchOverview>> {
  return request({ url: '/qms/workbench/overview', method: 'get' })
}
