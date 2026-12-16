import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { PurchaseOrder, PurchaseOrderQueryParams } from '@/types/api/erp/purchase/order/order'

/** 查询采购订单分页列表 */
export function listOrder(query: PurchaseOrderQueryParams): Promise<TableDataInfo<PurchaseOrder[]>> {
  return request({ url: '/purchase/order/list', method: 'get', params: query })
}

/** 查询采购订单详情（含明细与供应商展示字段） */
export function getOrder(id: string): Promise<AjaxResult<PurchaseOrder>> {
  return request({ url: '/purchase/order/' + id, method: 'get' })
}

/** 新增采购订单（返回新订单ID） */
export function addOrder(data: PurchaseOrder): Promise<AjaxResult<string>> {
  return request({ url: '/purchase/order', method: 'post', data })
}

/** 修改采购订单（仅草稿/已驳回） */
export function updateOrder(data: PurchaseOrder): Promise<AjaxResult> {
  return request({ url: '/purchase/order', method: 'put', data })
}

/** 删除采购订单（仅草稿/已驳回且无收货记录） */
export function delOrder(id: string | string[]): Promise<AjaxResult> {
  return request({ url: '/purchase/order/' + id, method: 'delete' })
}

/** 审批生效（生效后才允许收货） */
export function approveOrder(id: string): Promise<AjaxResult> {
  return request({ url: '/purchase/order/approve/' + id, method: 'put' })
}

/** 关闭订单（关闭后不再允许收货/作废收货单） */
export function closeOrder(id: string): Promise<AjaxResult> {
  return request({ url: '/purchase/order/close/' + id, method: 'put' })
}
