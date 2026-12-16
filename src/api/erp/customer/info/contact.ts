import request from '@/utils/request'
import type { AjaxResult, TableDataInfo } from '@/types'
import type { CustomerContact } from '@/types/api/erp/customer/info'

// ==================== 客户联系人 ====================

/** 查询指定客户的联系人列表（不分页） */
export function listContact(customerId: string): Promise<TableDataInfo<CustomerContact[]>> {
  return request({ url: '/customer/contact/list', method: 'get', params: { customerId } })
}

/** 查询联系人详情 */
export function getContact(id: string): Promise<AjaxResult<CustomerContact>> {
  return request({ url: '/customer/contact/' + id, method: 'get' })
}

/** 新增联系人（设为首要联系人时自动降级其他联系人） */
export function addContact(data: CustomerContact): Promise<AjaxResult> {
  return request({ url: '/customer/contact', method: 'post', data })
}

/** 修改联系人（归属客户不可变更） */
export function updateContact(data: CustomerContact): Promise<AjaxResult> {
  return request({ url: '/customer/contact', method: 'put', data })
}

/** 删除联系人（逻辑删除） */
export function delContact(id: string | string[]): Promise<AjaxResult> {
  return request({ url: '/customer/contact/' + id, method: 'delete' })
}
