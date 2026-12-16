import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { ProjectWorklog, ProjectWorklogQuery } from '@/types/api/plm/worklog'

/** 工时记录分页（beginDate/endDate 为 yyyy-MM-dd，服务端按 work_date 过滤） */
export function listWorklog(query: ProjectWorklogQuery): Promise<TableDataInfo<ProjectWorklog>> {
  const { beginDate, endDate, ...rest } = query
  return request({ url: '/pm/worklog/list', method: 'get', params: { ...rest, beginDate, endDate } })
}

/** 工时详情 */
export function getWorklog(id: string): Promise<AjaxResult<ProjectWorklog>> {
  return request({ url: '/pm/worklog/' + id, method: 'get' })
}

/** 新增工时（仅草稿；工时>0、日期不晚于今天） */
export function addWorklog(data: ProjectWorklog): Promise<AjaxResult<string>> {
  return request({ url: '/pm/worklog', method: 'post', data })
}

/** 修改工时（仅草稿，需回传 version） */
export function updateWorklog(data: ProjectWorklog): Promise<AjaxResult> {
  return request({ url: '/pm/worklog', method: 'put', data })
}

/** 确认工时（草稿→已确认，回写任务实际工时） */
export function confirmWorklog(id: string): Promise<AjaxResult> {
  return request({ url: '/pm/worklog/' + id + '/confirm', method: 'post' })
}

/** 冲销工时（需原因） */
export function voidWorklog(id: string, reason?: string): Promise<AjaxResult> {
  return request({ url: '/pm/worklog/' + id + '/void', method: 'post', params: { reason } })
}

/** 删除工时（仅草稿） */
export function delWorklog(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/pm/worklog/' + ids, method: 'delete' })
}
