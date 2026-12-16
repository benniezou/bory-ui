import request from '@/utils/request'
import type { AjaxResult, TableDataInfo } from '@/types'
import type { CustomerBank } from '@/types/api/erp/customer/info'

// ==================== 客户银行账户 ====================

/** 查询指定客户的银行账户列表（不分页，账号只出末四位） */
export function listBank(customerId: string): Promise<TableDataInfo<CustomerBank[]>> {
  return request({ url: '/customer/bank/list', method: 'get', params: { customerId } })
}

/** 查询银行账户详情（账号只出末四位） */
export function getBank(id: string): Promise<AjaxResult<CustomerBank>> {
  return request({ url: '/customer/bank/' + id, method: 'get' })
}

/** 新增银行账户（bankAccountNo 传账号明文，服务端加密落库） */
export function addBank(data: CustomerBank): Promise<AjaxResult> {
  return request({ url: '/customer/bank', method: 'post', data })
}

/** 修改银行账户（bankAccountNo 留空表示沿用原账号） */
export function updateBank(data: CustomerBank): Promise<AjaxResult> {
  return request({ url: '/customer/bank', method: 'put', data })
}

/** 设为默认银行账户（同客户其他账户自动降级） */
export function changeDefaultBank(id: string): Promise<AjaxResult> {
  return request({ url: '/customer/bank/changeDefault/' + id, method: 'put' })
}

/** 删除银行账户（逻辑删除） */
export function delBank(id: string | string[]): Promise<AjaxResult> {
  return request({ url: '/customer/bank/' + id, method: 'delete' })
}
