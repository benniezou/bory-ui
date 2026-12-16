import request from '@/utils/request'
import type { AjaxResult, TableDataInfo } from '@/types'
import type { SupplierBankAccount } from '@/types/api/erp/supplier/info'

// ==================== 供应商银行账户 ====================

/** 查询指定供应商的银行账户列表（不分页，账号只出末四位） */
export function listBankAccount(supplierId: string): Promise<TableDataInfo<SupplierBankAccount[]>> {
  return request({ url: '/supplier/bank/list', method: 'get', params: { supplierId } })
}

/** 查询银行账户详情（账号只出末四位） */
export function getBankAccount(id: string): Promise<AjaxResult<SupplierBankAccount>> {
  return request({ url: '/supplier/bank/' + id, method: 'get' })
}

/** 新增银行账户（bankAccountNo 传账号明文，服务端加密落库） */
export function addBankAccount(data: SupplierBankAccount): Promise<AjaxResult> {
  return request({ url: '/supplier/bank', method: 'post', data })
}

/** 修改银行账户（bankAccountNo 留空表示沿用原账号） */
export function updateBankAccount(data: SupplierBankAccount): Promise<AjaxResult> {
  return request({ url: '/supplier/bank', method: 'put', data })
}

/** 设为默认结算账户 */
export function changeDefaultBankAccount(id: string): Promise<AjaxResult> {
  return request({ url: '/supplier/bank/changeDefault/' + id, method: 'put' })
}

/** 删除银行账户（逻辑删除） */
export function delBankAccount(id: string | string[]): Promise<AjaxResult> {
  return request({ url: '/supplier/bank/' + id, method: 'delete' })
}