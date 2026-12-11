import type { AjaxResult, TableDataInfo } from '@/types'
import type {
  ApInvoiceDetail,
  ApInvoiceSaveRequest,
  ApPaymentDetail,
  ApPaymentSaveRequest,
  ApWriteoffRequest,
  FmApInvoice,
  FmApInvoiceQuery,
  FmApPayment,
  FmApPaymentQuery
} from '@/types/api/fms/ap'
import request from '@/utils/request'

// ---- 应付发票 ----

export function listInvoice(query: FmApInvoiceQuery): Promise<TableDataInfo<FmApInvoice>> {
  return request({ url: '/fms/ap/invoice/list', method: 'get', params: query })
}

export function getInvoice(id: string): Promise<AjaxResult<ApInvoiceDetail>> {
  return request({ url: '/fms/ap/invoice/' + id, method: 'get' })
}

export function addInvoice(data: ApInvoiceSaveRequest): Promise<AjaxResult<string>> {
  return request({ url: '/fms/ap/invoice', method: 'post', data })
}

export function updateInvoice(data: ApInvoiceSaveRequest): Promise<AjaxResult<string>> {
  return request({ url: '/fms/ap/invoice', method: 'put', data })
}

export function delInvoice(id: string): Promise<AjaxResult> {
  return request({ url: '/fms/ap/invoice/' + id, method: 'delete' })
}

export function reviewInvoice(id: string): Promise<AjaxResult> {
  return request({ url: `/fms/ap/invoice/${id}/review`, method: 'put' })
}

export function postInvoice(id: string): Promise<AjaxResult> {
  return request({ url: `/fms/ap/invoice/${id}/post`, method: 'put' })
}

export function reverseInvoice(id: string, reason?: string): Promise<AjaxResult<string>> {
  return request({ url: `/fms/ap/invoice/${id}/reverse`, method: 'put', data: { reason } })
}

// ---- 应付付款单 ----

export function listPayment(query: FmApPaymentQuery): Promise<TableDataInfo<FmApPayment>> {
  return request({ url: '/fms/ap/payment/list', method: 'get', params: query })
}

export function getPayment(id: string): Promise<AjaxResult<ApPaymentDetail>> {
  return request({ url: '/fms/ap/payment/' + id, method: 'get' })
}

export function addPayment(data: ApPaymentSaveRequest): Promise<AjaxResult<string>> {
  return request({ url: '/fms/ap/payment', method: 'post', data })
}

export function updatePayment(data: ApPaymentSaveRequest): Promise<AjaxResult<string>> {
  return request({ url: '/fms/ap/payment', method: 'put', data })
}

export function delPayment(id: string): Promise<AjaxResult> {
  return request({ url: '/fms/ap/payment/' + id, method: 'delete' })
}

export function reviewPayment(id: string): Promise<AjaxResult> {
  return request({ url: `/fms/ap/payment/${id}/review`, method: 'put' })
}

export function postPayment(id: string): Promise<AjaxResult> {
  return request({ url: `/fms/ap/payment/${id}/post`, method: 'put' })
}

export function reversePayment(id: string, reason?: string): Promise<AjaxResult<string>> {
  return request({ url: `/fms/ap/payment/${id}/reverse`, method: 'put', data: { reason } })
}

// ---- 应付核销 / 反核销 ----

export function writeOff(data: ApWriteoffRequest): Promise<AjaxResult<string>> {
  return request({ url: '/fms/ap/writeoff', method: 'post', data })
}

export function reverseWriteoff(id: string, reason?: string): Promise<AjaxResult> {
  return request({ url: `/fms/ap/writeoff/${id}/reverse`, method: 'post', data: { reason } })
}
