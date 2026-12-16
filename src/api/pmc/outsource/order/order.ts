import request from '@/utils/request'
import type { AjaxResult, TableDataInfo } from '@/types'
import type {
  OsOrder,
  OsOrderForm,
  OsOrderDetailVO,
  CloseCheck,
  OsOrderChange,
  OsAlertLog,
} from '@/types/api/pmc/outsource/order/order'

/** 查询委外订单分页列表 */
export function listOrder(query: Record<string, any>): Promise<TableDataInfo<OsOrder[]>> {
  return request({ url: '/outsource/orders/list', method: 'get', params: query })
}

/** 查询委外订单详情（头 + 明细/工序/用料/模具/变更） */
export function getOrder(id: string): Promise<AjaxResult<OsOrderDetailVO>> {
  return request({ url: `/outsource/orders/${id}`, method: 'get' })
}

/** 新增委外订单 */
export function addOrder(data: OsOrderForm): Promise<AjaxResult<string>> {
  return request({ url: '/outsource/orders', method: 'post', data })
}

/** 修改委外订单 */
export function updateOrder(id: string, data: OsOrderForm): Promise<AjaxResult<string>> {
  return request({ url: `/outsource/orders/${id}`, method: 'put', data })
}

/** 删除委外订单 */
export function delOrder(id: string): Promise<AjaxResult> {
  return request({ url: `/outsource/orders/${id}`, method: 'delete' })
}

/** 由需求生成委外订单 */
export function fromDemand(data: Record<string, any>): Promise<AjaxResult<string>> {
  return request({ url: '/outsource/orders/from-demand', method: 'post', data })
}

/** 审核委外订单 */
export function approveOrder(id: string): Promise<AjaxResult> {
  return request({ url: `/outsource/orders/${id}/approve`, method: 'post' })
}

/** 取消委外订单 */
export function cancelOrder(id: string): Promise<AjaxResult> {
  return request({ url: `/outsource/orders/${id}/cancel`, method: 'post' })
}

/** 结案「三清」预检 */
export function closeCheck(id: string): Promise<AjaxResult<CloseCheck>> {
  return request({ url: `/outsource/orders/${id}/close-check`, method: 'get' })
}

/** 结案 */
export function closeOrder(id: string): Promise<AjaxResult> {
  return request({ url: `/outsource/orders/${id}/close`, method: 'post' })
}

/** 查询订单变更分页列表 */
export function listChanges(query: Record<string, any>): Promise<TableDataInfo<OsOrderChange[]>> {
  return request({ url: '/outsource/order-changes/list', method: 'get', params: query })
}

/** 提交订单变更 */
export function addChange(data: Record<string, any>): Promise<AjaxResult<string>> {
  return request({ url: '/outsource/order-changes', method: 'post', data })
}

/** 审核通过变更 */
export function approveChange(id: string): Promise<AjaxResult> {
  return request({ url: `/outsource/order-changes/${id}/approve`, method: 'post' })
}

/** 驳回变更 */
export function rejectChange(id: string): Promise<AjaxResult> {
  return request({ url: `/outsource/order-changes/${id}/reject`, method: 'post' })
}

/** 查询预警分页列表 */
export function listAlerts(query: Record<string, any>): Promise<TableDataInfo<OsAlertLog[]>> {
  return request({ url: '/outsource/alerts/list', method: 'get', params: query })
}

/** 处理预警 */
export function handleAlert(id: string): Promise<AjaxResult> {
  return request({ url: `/outsource/alerts/${id}/handle`, method: 'post' })
}
