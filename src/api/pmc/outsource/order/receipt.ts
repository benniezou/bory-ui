import request from '@/utils/request'
import type { AjaxResult, TableDataInfo } from '@/types'
import type {
  OsReceipt,
  OsReceiptDetailVO,
  OsReceiptForm,
  OsQcRecord,
  OsQcRecordDetailVO,
  OsQcJudgeForm,
} from '@/types/api/pmc/outsource/order/receipt'

/** 查询收货单分页列表 */
export function listReceipt(query: Record<string, any>): Promise<TableDataInfo<OsReceipt[]>> {
  return request({ url: '/outsource/receipts/list', method: 'get', params: query })
}

/** 查询收货单详情 */
export function getReceipt(id: string): Promise<AjaxResult<OsReceiptDetailVO>> {
  return request({ url: `/outsource/receipts/${id}`, method: 'get' })
}

/** 新增收货单 */
export function addReceipt(data: OsReceiptForm): Promise<AjaxResult<string>> {
  return request({ url: '/outsource/receipts', method: 'post', data })
}

/** 修改收货单 */
export function updateReceipt(id: string, data: OsReceiptForm): Promise<AjaxResult<string>> {
  return request({ url: `/outsource/receipts/${id}`, method: 'put', data })
}

/** 删除收货单 */
export function delReceipt(id: string): Promise<AjaxResult> {
  return request({ url: `/outsource/receipts/${id}`, method: 'delete' })
}

/** 确认收货（生成待检记录/统一放行） */
export function confirmReceipt(id: string): Promise<AjaxResult> {
  return request({ url: `/outsource/receipts/${id}/confirm`, method: 'post' })
}

/** 查询质检记录分页列表 */
export function listQcRecord(query: Record<string, any>): Promise<TableDataInfo<OsQcRecord[]>> {
  return request({ url: '/outsource/qc-records/list', method: 'get', params: query })
}

/** 查询质检记录详情 */
export function getQcRecord(id: string): Promise<AjaxResult<OsQcRecordDetailVO>> {
  return request({ url: `/outsource/qc-records/${id}`, method: 'get' })
}

/** 提交质检判定 */
export function judgeQc(id: string, data: OsQcJudgeForm): Promise<AjaxResult> {
  return request({ url: `/outsource/qc-records/${id}/judge`, method: 'post', data })
}
