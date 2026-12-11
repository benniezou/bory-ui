import type { AjaxResult, TableDataInfo } from '@/types'
import type {
  ArInvoiceDetail,
  ArInvoiceSaveRequest,
  ArReceiptDetail,
  ArReceiptSaveRequest,
  ArWriteoffRequest,
  FmArInvoice,
  FmArInvoiceQuery,
  FmArReceipt,
  FmArReceiptQuery
} from '@/types/api/fms/ar'
import request from '@/utils/request'

// ---- 应收发票 ----

export function listInvoice(query: FmArInvoiceQuery): Promise<TableDataInfo<FmArInvoice>> {
  return request({ url: '/fms/ar/invoice/list', method: 'get', params: query })
}

export function getInvoice(id: string): Promise<AjaxResult<ArInvoiceDetail>> {
  return request({ url: '/fms/ar/invoice/' + id, method: 'get' })
}

export function addInvoice(data: ArInvoiceSaveRequest): Promise<AjaxResult<string>> {
  return request({ url: '/fms/ar/invoice', method: 'post', data })
}

export function updateInvoice(data: ArInvoiceSaveRequest): Promise<AjaxResult<string>> {
  return request({ url: '/fms/ar/invoice', method: 'put', data })
}

export function delInvoice(id: string): Promise<AjaxResult> {
  return request({ url: '/fms/ar/invoice/' + id, method: 'delete' })
}

export function reviewInvoice(id: string): Promise<AjaxResult> {
  return request({ url: `/fms/ar/invoice/${id}/review`, method: 'put' })
}

export function postInvoice(id: string): Promise<AjaxResult> {
  return request({ url: `/fms/ar/invoice/${id}/post`, method: 'put' })
}

export function reverseInvoice(id: string, reason?: string): Promise<AjaxResult<string>> {
  return request({ url: `/fms/ar/invoice/${id}/reverse`, method: 'put', data: { reason } })
}

// ---- 应收收款单 ----

export function listReceipt(query: FmArReceiptQuery): Promise<TableDataInfo<FmArReceipt>> {
  return request({ url: '/fms/ar/receipt/list', method: 'get', params: query })
}

export function getReceipt(id: string): Promise<AjaxResult<ArReceiptDetail>> {
  return request({ url: '/fms/ar/receipt/' + id, method: 'get' })
}

export function addReceipt(data: ArReceiptSaveRequest): Promise<AjaxResult<string>> {
  return request({ url: '/fms/ar/receipt', method: 'post', data })
}

export function updateReceipt(data: ArReceiptSaveRequest): Promise<AjaxResult<string>> {
  return request({ url: '/fms/ar/receipt', method: 'put', data })
}

export function delReceipt(id: string): Promise<AjaxResult> {
  return request({ url: '/fms/ar/receipt/' + id, method: 'delete' })
}

export function reviewReceipt(id: string): Promise<AjaxResult> {
  return request({ url: `/fms/ar/receipt/${id}/review`, method: 'put' })
}

export function postReceipt(id: string): Promise<AjaxResult> {
  return request({ url: `/fms/ar/receipt/${id}/post`, method: 'put' })
}

export function reverseReceipt(id: string, reason?: string): Promise<AjaxResult<string>> {
  return request({ url: `/fms/ar/receipt/${id}/reverse`, method: 'put', data: { reason } })
}

// ---- 应收核销 / 反核销 ----

export function writeOff(data: ArWriteoffRequest): Promise<AjaxResult<string>> {
  return request({ url: '/fms/ar/writeoff', method: 'post', data })
}

export function reverseWriteoff(id: string, reason?: string): Promise<AjaxResult> {
  return request({ url: `/fms/ar/writeoff/${id}/reverse`, method: 'post', data: { reason } })
}
