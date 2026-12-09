import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  PmClosureCheck,
  PmClosureQuery,
  PmClosureRecord,
  PmClosureSaveForm,
} from '@/types/api/pm/closure'

/** 结项记录分页 */
export function listClosure(query: PmClosureQuery): Promise<TableDataInfo<PmClosureRecord>> {
  return request({ url: '/pm/closure/list', method: 'get', params: query })
}

/** 项目最近一次结项记录 */
export function getLatestClosure(projectId: string): Promise<AjaxResult<PmClosureRecord>> {
  return request({ url: '/pm/closure/latest/' + projectId, method: 'get' })
}

/** 实时结项检查（5 条硬门禁） */
export function checkClosure(projectId: string): Promise<AjaxResult<PmClosureCheck>> {
  return request({ url: '/pm/closure/check/' + projectId, method: 'get' })
}

/** 执行结项（返回结项记录ID；检查未通过时后端拒绝并留痕） */
export function closeProject(projectId: string, data?: PmClosureSaveForm): Promise<AjaxResult<string>> {
  return request({ url: '/pm/closure/close/' + projectId, method: 'post', data })
}

/** 项目重开（已结项→进行中，需原因） */
export function reopenProject(projectId: string, reason: string): Promise<AjaxResult> {
  return request({ url: '/pm/closure/reopen/' + projectId, method: 'post', data: { reason } })
}
