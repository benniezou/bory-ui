import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { PrintPrinter, PrintPrinterQueryParams } from '@/types/api/print/printer'

/** 查询打印机分页列表 */
export function listPrinter(query: PrintPrinterQueryParams): Promise<TableDataInfo<PrintPrinter[]>> {
  return request({ url: '/print/printer/list', method: 'get', params: query })
}

/** 启用中的打印机选项 */
export function printerOptions(): Promise<AjaxResult<PrintPrinter[]>> {
  return request({ url: '/print/printer/options', method: 'get' })
}

/** 查询打印机详情 */
export function getPrinter(id: string): Promise<AjaxResult<PrintPrinter>> {
  return request({ url: '/print/printer/' + id, method: 'get' })
}

/** 新增打印机 */
export function addPrinter(data: PrintPrinter): Promise<AjaxResult> {
  return request({ url: '/print/printer', method: 'post', data })
}

/** 修改打印机 */
export function updatePrinter(data: PrintPrinter): Promise<AjaxResult> {
  return request({ url: '/print/printer', method: 'put', data })
}

/** 删除打印机 */
export function delPrinter(id: string | string[]): Promise<AjaxResult> {
  return request({ url: '/print/printer/' + id, method: 'delete' })
}
