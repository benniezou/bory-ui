import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { InspectionTask, TaskCreateDTO, TaskDetail, TaskQueryParams } from '@/types/api/qms'

/** 查询检验任务分页列表 */
export function listTask(query: TaskQueryParams): Promise<TableDataInfo<InspectionTask[]>> {
  return request({ url: '/qms/task/list', method: 'get', params: query })
}

/** 查询检验任务详情（含明细项与执行单） */
export function getTask(id: string): Promise<AjaxResult<TaskDetail>> {
  return request({ url: '/qms/task/' + id, method: 'get' })
}

/** 创建检验任务 */
export function addTask(data: TaskCreateDTO): Promise<AjaxResult> {
  return request({ url: '/qms/task', method: 'post', data })
}

/** 指派检验员 */
export function assignTask(id: string, assigneeId: string): Promise<AjaxResult> {
  return request({ url: '/qms/task/' + id + '/assign', method: 'post', params: { assigneeId } })
}

/** 取消检验任务 */
export function cancelTask(id: string, reason?: string): Promise<AjaxResult> {
  return request({ url: '/qms/task/' + id + '/cancel', method: 'post', params: { reason } })
}
