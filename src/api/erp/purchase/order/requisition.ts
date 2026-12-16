import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  PurchaseConvertPayload,
  PurchaseRequisition,
  PurchaseRequisitionQueryParams,
} from '@/types/api/erp/purchase/order/requisition'

/** 查询采购申请分页列表 */
export function listRequisition(query: PurchaseRequisitionQueryParams): Promise<TableDataInfo<PurchaseRequisition[]>> {
  return request({ url: '/purchase/requisition/list', method: 'get', params: query })
}

/** 查询采购申请详情（含明细与剩余可转量） */
export function getRequisition(id: string): Promise<AjaxResult<PurchaseRequisition>> {
  return request({ url: '/purchase/requisition/' + id, method: 'get' })
}

/** 新增采购申请（单号由编码中心发号） */
export function addRequisition(data: PurchaseRequisition): Promise<AjaxResult> {
  return request({ url: '/purchase/requisition', method: 'post', data })
}

/** 修改采购申请（仅草稿/已驳回且未发生转单） */
export function updateRequisition(data: PurchaseRequisition): Promise<AjaxResult> {
  return request({ url: '/purchase/requisition', method: 'put', data })
}

/** 删除采购申请 */
export function delRequisition(id: string | string[]): Promise<AjaxResult> {
  return request({ url: '/purchase/requisition/' + id, method: 'delete' })
}

/** 审批通过 */
export function approveRequisition(id: string): Promise<AjaxResult> {
  return request({ url: '/purchase/requisition/approve/' + id, method: 'put' })
}

/** 转采购订单（items 为空表示按剩余量整单转，只生成草稿订单） */
export function convertRequisition(data: PurchaseConvertPayload): Promise<AjaxResult<string>> {
  return request({ url: '/purchase/requisition/convert', method: 'post', data })
}
