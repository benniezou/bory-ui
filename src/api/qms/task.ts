import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { QmsInspectionTask, QmsTaskCreateDTO, QmsTaskDetail, QmsTaskQueryParams } from '@/types/api/qms'

/** 查询检验任务分页列表 */
export function listTask(query: QmsTaskQueryParams): Promise<TableDataInfo<QmsInspectionTask[]>> {
  return request({ url: '/qms/task/list', method: 'get', params: query })
}

/** 查询检验任务详情（含明细项与执行单） */
export function getTask(id: string): Promise<AjaxResult<QmsTaskDetail>> {
  return request({ url: '/qms/task/' + id, method: 'get' })
}

/** 创建检验任务 */
export function addTask(data: QmsTaskCreateDTO): Promise<AjaxResult> {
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
