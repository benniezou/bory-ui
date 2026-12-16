import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { PurchaseReceipt, PurchaseReceiptQueryParams } from '@/types/api/erp/purchase/order/receipt'

/** 查询采购收货单分页列表 */
export function listReceipt(query: PurchaseReceiptQueryParams): Promise<TableDataInfo<PurchaseReceipt[]>> {
  return request({ url: '/purchase/receipt/list', method: 'get', params: query })
}

/** 查询采购收货单详情（含明细） */
export function getReceipt(id: string): Promise<AjaxResult<PurchaseReceipt>> {
  return request({ url: '/purchase/receipt/' + id, method: 'get' })
}

/** 收货确认（新增即入库，返回新收货单ID） */
export function addReceipt(data: PurchaseReceipt): Promise<AjaxResult<string>> {
  return request({ url: '/purchase/receipt', method: 'post', data })
}

/** 作废收货单（数量原路扣回） */
export function cancelReceipt(id: string): Promise<AjaxResult> {
  return request({ url: '/purchase/receipt/cancel/' + id, method: 'put' })
}
