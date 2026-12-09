import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  QmsDispatchResult,
  QmsPatrolGenerateDTO,
  QmsPatrolRule,
  QmsPatrolRuleQueryParams,
  QmsPatrolSchedule,
  QmsPatrolScheduleQueryParams
} from '@/types/api/qms'

/** 巡检规则分页 */
export function listPatrolRule(query: QmsPatrolRuleQueryParams): Promise<TableDataInfo<QmsPatrolRule[]>> {
  return request({ url: '/qms/patrol/rule/list', method: 'get', params: query })
}

/** 巡检规则下拉 */
export function patrolRuleOptions(): Promise<AjaxResult<QmsPatrolRule[]>> {
  return request({ url: '/qms/patrol/rule/options', method: 'get' })
}

/** 巡检规则详情 */
export function getPatrolRule(id: string): Promise<AjaxResult<QmsPatrolRule>> {
  return request({ url: '/qms/patrol/rule/' + id, method: 'get' })
}

/** 新建巡检规则 */
export function addPatrolRule(data: QmsPatrolRule): Promise<AjaxResult> {
  return request({ url: '/qms/patrol/rule', method: 'post', data })
}

/** 修改巡检规则 */
export function updatePatrolRule(data: QmsPatrolRule): Promise<AjaxResult> {
  return request({ url: '/qms/patrol/rule', method: 'put', data })
}

/** 删除巡检规则 */
export function delPatrolRule(id: string): Promise<AjaxResult> {
  return request({ url: '/qms/patrol/rule/' + id, method: 'delete' })
}

/** 巡检排程分页 */
export function listPatrolSchedule(query: QmsPatrolScheduleQueryParams): Promise<TableDataInfo<QmsPatrolSchedule[]>> {
  return request({ url: '/qms/patrol/schedule/list', method: 'get', params: query })
}

/** 生成排程 */
export function generatePatrolSchedules(data: QmsPatrolGenerateDTO): Promise<AjaxResult> {
  return request({ url: '/qms/patrol/schedule/generate', method: 'post', data })
}

/** 派发到期排程（生成检验任务） */
export function dispatchDueSchedules(): Promise<AjaxResult<QmsDispatchResult>> {
  return request({ url: '/qms/patrol/schedule/dispatch-due', method: 'post' })
}

/** 跳过排程 */
export function skipSchedule(id: string, reason: string): Promise<AjaxResult> {
  return request({ url: '/qms/patrol/schedule/' + id + '/skip', method: 'post', params: { reason } })
}
