import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { SalesDelivery, SalesDeliveryQueryParams } from '@/types/api/erp/sales/delivery'

/** 销售发货单分页列表 */
export function listDelivery(query: SalesDeliveryQueryParams): Promise<TableDataInfo<SalesDelivery[]>> {
  return request({ url: '/sales/delivery/list', method: 'get', params: query })
}

/** 发货单详情（含拣货明细行） */
export function getDelivery(id: string): Promise<AjaxResult<SalesDelivery>> {
  return request({ url: '/sales/delivery/' + id, method: 'get' })
}

/** 新建待拣货发货单（单号由编码中心 SALES_DELIVERY 发放，返回新单据ID） */
export function addDelivery(data: SalesDelivery): Promise<AjaxResult<string>> {
  return request({ url: '/sales/delivery', method: 'post', data })
}

/** 修改待拣货发货单（重建明细行；已出库需先红冲后重新发货） */
export function updateDelivery(id: string, data: SalesDelivery): Promise<AjaxResult> {
  return request({ url: '/sales/delivery', method: 'put', data: { ...data, id } })
}

/** 红冲已出库发货单：红字回补库存、退回预占并回滚订单已发数量 */
export function reverseDelivery(id: string): Promise<AjaxResult<number>> {
  return request({ url: '/sales/delivery/' + id + '/reverse', method: 'post' })
}

/** 过账：生成并过账 SALES_OUT 出库单并核销预占（返回库存流水条数，已过账返回 0） */
export function postDelivery(id: string): Promise<AjaxResult<number>> {
  return request({ url: '/sales/delivery/' + id + '/post', method: 'post' })
}

/** 作废待拣货发货单（已出库拒绝） */
export function cancelDelivery(id: string): Promise<AjaxResult> {
  return request({ url: '/sales/delivery/cancel/' + id, method: 'put' })
}
