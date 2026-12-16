import request from '@/utils/request'
import type { AjaxResult, TableDataInfo } from '@/types'
import type {
  OsMaterialReturn,
  OsMaterialReturnDetailVO,
  OsReturnForm,
} from '@/types/api/pmc/outsource/order/return'

/** 查询退补料单分页列表 */
export function listReturn(query: Record<string, any>): Promise<TableDataInfo<OsMaterialReturn[]>> {
  return request({ url: '/outsource/returns/list', method: 'get', params: query })
}

/** 查询退补料单详情 */
export function getReturn(id: string): Promise<AjaxResult<OsMaterialReturnDetailVO>> {
  return request({ url: `/outsource/returns/${id}`, method: 'get' })
}

/** 新增退补料单 */
export function addReturn(data: OsReturnForm): Promise<AjaxResult<string>> {
  return request({ url: '/outsource/returns', method: 'post', data })
}

/** 修改退补料单 */
export function updateReturn(id: string, data: OsReturnForm): Promise<AjaxResult<string>> {
  return request({ url: `/outsource/returns/${id}`, method: 'put', data })
}

/** 删除退补料单 */
export function delReturn(id: string): Promise<AjaxResult> {
  return request({ url: `/outsource/returns/${id}`, method: 'delete' })
}

/** 确认退补料 */
export function confirmReturn(id: string): Promise<AjaxResult> {
  return request({ url: `/outsource/returns/${id}/confirm`, method: 'post' })
}
