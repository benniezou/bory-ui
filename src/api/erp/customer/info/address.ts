import request from '@/utils/request'
import type { AjaxResult, TableDataInfo } from '@/types'
import type { CustomerAddress } from '@/types/api/erp/customer/info'

// ==================== 客户地址簿 ====================

/** 查询指定客户的地址列表（不分页） */
export function listAddress(customerId: string): Promise<TableDataInfo<CustomerAddress[]>> {
  return request({ url: '/customer/address/list', method: 'get', params: { customerId } })
}

/** 查询地址详情 */
export function getAddress(id: string): Promise<AjaxResult<CustomerAddress>> {
  return request({ url: '/customer/address/' + id, method: 'get' })
}

/** 新增地址（设为默认时自动降级同客户同类型的其他默认地址） */
export function addAddress(data: CustomerAddress): Promise<AjaxResult> {
  return request({ url: '/customer/address', method: 'post', data })
}

/** 修改地址（归属客户不可变更） */
export function updateAddress(data: CustomerAddress): Promise<AjaxResult> {
  return request({ url: '/customer/address', method: 'put', data })
}

/** 删除地址（逻辑删除） */
export function delAddress(id: string | string[]): Promise<AjaxResult> {
  return request({ url: '/customer/address/' + id, method: 'delete' })
}
