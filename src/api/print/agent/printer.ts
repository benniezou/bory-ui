import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { Printer, PrinterQueryParams } from '@/types/api/print/agent/printer'

/** 查询打印机分页列表 */
export function listPrinter(query: PrinterQueryParams): Promise<TableDataInfo<Printer[]>> {
  return request({ url: '/print/printer/list', method: 'get', params: query })
}

/** 启用中的打印机选项 */
export function printerOptions(): Promise<AjaxResult<Printer[]>> {
  return request({ url: '/print/printer/options', method: 'get' })
}

/** 查询打印机详情 */
export function getPrinter(id: string): Promise<AjaxResult<Printer>> {
  return request({ url: '/print/printer/' + id, method: 'get' })
}

/** 新增打印机 */
export function addPrinter(data: Printer): Promise<AjaxResult> {
  return request({ url: '/print/printer', method: 'post', data })
}

/** 修改打印机 */
export function updatePrinter(data: Printer): Promise<AjaxResult> {
  return request({ url: '/print/printer', method: 'put', data })
}

/** 删除打印机 */
export function delPrinter(id: string | string[]): Promise<AjaxResult> {
  return request({ url: '/print/printer/' + id, method: 'delete' })
}
