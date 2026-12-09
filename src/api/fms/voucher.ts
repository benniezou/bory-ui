import type { AjaxResult, TableDataInfo } from '@/types'
import type {
  FmGlVoucher,
  FmGlVoucherQuery,
  VoucherDetail,
  VoucherSaveRequest
} from '@/types/api/fms/gl'
import request from '@/utils/request'

export function listVoucher(query: FmGlVoucherQuery): Promise<TableDataInfo<FmGlVoucher[]>> {
  return request({ url: '/fms/gl/voucher/list', method: 'get', params: query })
}

export function getVoucher(id: string): Promise<AjaxResult<VoucherDetail>> {
  return request({ url: '/fms/gl/voucher/' + id, method: 'get' })
}

export function addVoucher(data: VoucherSaveRequest): Promise<AjaxResult<string>> {
  return request({ url: '/fms/gl/voucher', method: 'post', data })
}

export function updateVoucher(data: VoucherSaveRequest): Promise<AjaxResult<string>> {
  return request({ url: '/fms/gl/voucher', method: 'put', data })
}

export function delVoucher(id: string): Promise<AjaxResult> {
  return request({ url: '/fms/gl/voucher/' + id, method: 'delete' })
}

export function reviewVoucher(id: string): Promise<AjaxResult> {
  return request({ url: `/fms/gl/voucher/${id}/review`, method: 'put' })
}

export function unreviewVoucher(id: string): Promise<AjaxResult> {
  return request({ url: `/fms/gl/voucher/${id}/unreview`, method: 'put' })
}

export function postVoucher(id: string): Promise<AjaxResult> {
  return request({ url: `/fms/gl/voucher/${id}/post`, method: 'put' })
}

export function reverseVoucher(id: string, reason?: string): Promise<AjaxResult<string>> {
  return request({ url: `/fms/gl/voucher/${id}/reverse`, method: 'put', data: { reason } })
}
