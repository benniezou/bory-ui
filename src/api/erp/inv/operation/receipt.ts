import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  ReceiptPostRequest,
  ReceiptValidationResult,
  StockReceipt,
  StockReceiptQueryParams
} from '@/types/api/erp/inv/operation/receipt'

/** 入库单分页列表 */
export function listReceipt(query: StockReceiptQueryParams): Promise<TableDataInfo<StockReceipt[]>> {
  return request({ url: '/inv/receipt/list', method: 'get', params: query })
}

/** 入库单详情（含明细行） */
export function getReceipt(id: string): Promise<AjaxResult<StockReceipt>> {
  return request({ url: '/inv/receipt/' + id, method: 'get' })
}

/** 新建草稿入库单（单号由编码中心发放，返回新单据ID） */
export function addReceipt(data: StockReceipt): Promise<AjaxResult<string>> {
  return request({ url: '/inv/receipt', method: 'post', data })
}

/** 修改草稿入库单（明细整单替换） */
export function updateReceipt(data: StockReceipt): Promise<AjaxResult> {
  return request({ url: '/inv/receipt', method: 'put', data })
}

/** 保存前业务校验（errors 拦截，warnings 提示） */
export function validateReceipt(data: StockReceipt): Promise<AjaxResult<ReceiptValidationResult>> {
  return request({ url: '/inv/receipt/validate', method: 'post', data })
}

/** 提交审核：草稿 → 待审核 */
export function submitReceipt(id: string): Promise<AjaxResult> {
  return request({ url: '/inv/receipt/' + id + '/submit', method: 'post' })
}

/** 审核通过：待审核 → 已审核 */
export function auditReceipt(id: string): Promise<AjaxResult> {
  return request({ url: '/inv/receipt/' + id + '/audit', method: 'post' })
}

/** 库存过账：已审核 → 已过账（requestId 幂等防重，返回写入流水条数） */
export function postReceipt(id: string, data: ReceiptPostRequest): Promise<AjaxResult<number>> {
  return request({ url: '/inv/receipt/' + id + '/post', method: 'post', data })
}

/** 作废入库单（已过账拒绝，需走冲销） */
export function cancelReceipt(id: string): Promise<AjaxResult> {
  return request({ url: '/inv/receipt/cancel/' + id, method: 'put' })
}
