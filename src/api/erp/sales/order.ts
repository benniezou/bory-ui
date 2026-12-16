import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  SalesCustomerDefaults,
  SalesOrder,
  SalesOrderLine,
  SalesOrderQueryParams,
} from '@/types/api/erp/sales/order'

/** 销售订单分页列表 */
export function listOrder(query: SalesOrderQueryParams): Promise<TableDataInfo<SalesOrder[]>> {
  return request({ url: '/sales/order/list', method: 'get', params: query })
}

/** 可发货订单选项（已审核 / 部分发货，最多 200 条） */
export function listDispatchableOrders(): Promise<AjaxResult<SalesOrder[]>> {
  return request({ url: '/sales/order/dispatchable', method: 'get' })
}

/** 客户履约默认值：联系人、收货地址、税率、付款条件、信用额度、默认仓库 */
export function getCustomerDefaults(customerId: string): Promise<AjaxResult<SalesCustomerDefaults>> {
  return request({ url: '/sales/order/customer-defaults/' + customerId, method: 'get' })
}

/** 销售订单详情（含明细行与未发量） */
export function getOrder(id: string): Promise<AjaxResult<SalesOrder>> {
  return request({ url: '/sales/order/' + id, method: 'get' })
}

/** 可发货行：未发量 > 0 且行未取消，回填可核销预占 */
export function listUnshippedLines(orderId: string): Promise<AjaxResult<SalesOrderLine[]>> {
  return request({ url: '/sales/order/' + orderId + '/unshipped-lines', method: 'get' })
}

/** 新建草稿销售订单（单号由编码中心 SALES_ORDER 发放，返回新单据ID） */
export function addOrder(data: SalesOrder): Promise<AjaxResult<string>> {
  return request({ url: '/sales/order', method: 'post', data })
}

/** 审核并锁库：按库存余额 FIFO 建立预占 */
export function approveOrder(id: string): Promise<AjaxResult> {
  return request({ url: '/sales/order/' + id + '/approve', method: 'post' })
}

/** 作废订单：释放全部有效预占（已发货订单拒绝） */
export function cancelOrder(id: string): Promise<AjaxResult> {
  return request({ url: '/sales/order/cancel/' + id, method: 'put' })
}
