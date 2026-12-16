import request from '@/utils/request'
import type { AjaxResult, TableDataInfo } from '@/types'
import type { Customer, CustomerChangeLog, CustomerQueryParams, OwnerOption } from '@/types/api/erp/customer/info'

// ==================== 客户主档 ====================

/** 查询客户分页列表 */
export function listCustomer(query: CustomerQueryParams): Promise<TableDataInfo<Customer[]>> {
  return request({ url: '/customer/info/list', method: 'get', params: query })
}

/** 查询客户选择器选项（仅正常状态，最多 200 条） */
export function listCustomerOptions(query?: CustomerQueryParams): Promise<AjaxResult<Customer[]>> {
  return request({ url: '/customer/info/options', method: 'get', params: query })
}

/** 查询归属销售员选项（仅启用状态，最多 500 条） */
export function listOwnerOptions(): Promise<AjaxResult<OwnerOption[]>> {
  return request({ url: '/customer/info/ownerOptions', method: 'get' })
}

/**
 * 查询客户详情（聚合联系人、地址、银行、负责人履历、标签、外部编码）
 *
 * @param unmask 是否返回联系人手机号明文；银行账号始终只出末四位
 */
export function getCustomer(id: string, unmask = false): Promise<AjaxResult<Customer>> {
  return request({ url: '/customer/info/' + id, method: 'get', params: { unmask: unmask ? 1 : 0 } })
}

/** 查询客户变更审计日志（按操作时间倒序，最多 500 条） */
export function listCustomerLogs(id: string, moduleType?: string): Promise<AjaxResult<CustomerChangeLog[]>> {
  return request({ url: '/customer/info/' + id + '/logs', method: 'get', params: { moduleType } })
}

/** 绑定客户标签（全量覆盖：提交空数组即清空） */
export function bindCustomerTags(id: string, tagIds: string[]): Promise<AjaxResult<number>> {
  return request({ url: '/customer/info/' + id + '/tags', method: 'put', data: tagIds })
}

/** 新增客户（编码由编码中心发号） */
export function addCustomer(data: Customer): Promise<AjaxResult> {
  return request({ url: '/customer/info', method: 'post', data })
}

/** 修改客户（支持部分字段更新） */
export function updateCustomer(data: Customer): Promise<AjaxResult> {
  return request({ url: '/customer/info', method: 'put', data })
}

/** 修改客户状态（0 正常 / 1 冻结 / 2 流失） */
export function changeCustomerStatus(id: string, status: string): Promise<AjaxResult> {
  return request({ url: '/customer/info/changeStatus', method: 'put', data: { id, status } })
}

/** 分配/回收客户：ownerUserId 为空表示退回公海池 */
export function transferCustomer(data: Customer): Promise<AjaxResult> {
  return request({ url: '/customer/info/transfer', method: 'put', data })
}

/** 删除客户（级联逻辑清理联系人、地址簿、银行、负责人履历） */
export function delCustomer(id: string | string[]): Promise<AjaxResult> {
  return request({ url: '/customer/info/' + id, method: 'delete' })
}
