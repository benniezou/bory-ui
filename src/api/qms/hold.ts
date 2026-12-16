import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { HoldCreateDTO, HoldDetail, HoldQueryParams, HoldReleaseDTO, QualityHold } from '@/types/api/qms'

/** 查询质量冻结分页列表 */
export function listHold(query: HoldQueryParams): Promise<TableDataInfo<QualityHold[]>> {
  return request({ url: '/qms/hold/list', method: 'get', params: query })
}

/** 查询冻结详情（含事件流水） */
export function getHold(id: string): Promise<AjaxResult<HoldDetail>> {
  return request({ url: '/qms/hold/' + id, method: 'get' })
}

/** 创建质量冻结 */
export function addHold(data: HoldCreateDTO): Promise<AjaxResult> {
  return request({ url: '/qms/hold', method: 'post', data })
}

/** 释放冻结 */
export function releaseHold(id: string, data: HoldReleaseDTO): Promise<AjaxResult> {
  return request({ url: '/qms/hold/' + id + '/release', method: 'post', data })
}

/** 取消冻结 */
export function cancelHold(id: string, reason: string): Promise<AjaxResult> {
  return request({ url: '/qms/hold/' + id + '/cancel', method: 'post', params: { reason } })
}
