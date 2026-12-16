import type { AjaxResult } from '@/types'
import request from '@/utils/request'
import type { ProjectWorkbenchStats } from '@/types/api/plm/workbench'

/** 项目工作台统计（计数 + 我的待办 + 里程碑 + 本月工时） */
export function getWorkbenchStats(): Promise<AjaxResult<ProjectWorkbenchStats>> {
  return request({ url: '/pm/workbench/stats', method: 'get' })
}
