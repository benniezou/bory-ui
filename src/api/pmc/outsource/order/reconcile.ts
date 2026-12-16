import request from '@/utils/request'
import type { AjaxResult, TableDataInfo } from '@/types'
import type {
  OsReconcileStatement,
  OsStatementDetailVO,
  OsStatementGenerateForm,
  OsStatementInvoiceForm,
  OsStatementPayForm,
} from '@/types/api/pmc/outsource/order/reconcile'

/** 查询对账单分页列表 */
export function listStatement(query: Record<string, any>): Promise<TableDataInfo<OsReconcileStatement[]>> {
  return request({ url: '/outsource/statements/list', method: 'get', params: query })
}

/** 查询对账单详情（费用明细） */
export function getStatement(id: string): Promise<AjaxResult<OsStatementDetailVO>> {
  return request({ url: `/outsource/statements/${id}`, method: 'get' })
}

/** 生成月度对账单 */
export function generateStatement(data: OsStatementGenerateForm): Promise<AjaxResult<string>> {
  return request({ url: '/outsource/statements/generate', method: 'post', data })
}

/** 确认对账单 */
export function confirmStatement(id: string): Promise<AjaxResult> {
  return request({ url: `/outsource/statements/${id}/confirm`, method: 'post' })
}

/** 对账单开票 */
export function invoiceStatement(id: string, data: OsStatementInvoiceForm): Promise<AjaxResult> {
  return request({ url: `/outsource/statements/${id}/invoice`, method: 'post', data })
}

/** 对账单付款 */
export function payStatement(id: string, data: OsStatementPayForm): Promise<AjaxResult> {
  return request({ url: `/outsource/statements/${id}/pay`, method: 'post', data })
}
