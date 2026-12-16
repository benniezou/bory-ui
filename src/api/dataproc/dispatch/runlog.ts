import request from '@/utils/request'
import type {AjaxResult, TableDataInfo} from '@/types'
import type {DispatchLog} from '@/types/api/dataproc/dispatch/runlog'

/**
 * 查询调度批次日志列表
 */
export function listRunLog(query?: any): Promise<TableDataInfo<DispatchLog[]>> {
  return request({ url: '/dispatch/runlog/list', method: 'get', params: query })
}

/**
 * 根据调度配置ID查询批次日志
 */
export function listRunLogByDispatch(dispatchId: number | string): Promise<AjaxResult<DispatchLog[]>> {
  return request({ url: '/dispatch/runlog/info/' + dispatchId, method: 'get' })
}

/**
 * 失败批次一键重跑
 */
export function rerunDispatch(dispatchId: number | string): Promise<AjaxResult> {
  return request({ url: '/dispatch/runlog/rerun/' + dispatchId, method: 'post' })
}

/**
 * 导出调度批次日志
 */
export function exportRunLog(query?: any) {
  return request({ url: '/dispatch/runlog/export', method: 'post', data: query })
}
