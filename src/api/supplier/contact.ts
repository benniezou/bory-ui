import request from '@/utils/request'
import type { AjaxResult, TableDataInfo } from '@/types'
import type { SupplierContact } from '@/types/api/supplier/info'

// ==================== 供应商联系人 ====================

/** 查询指定供应商的联系人列表（不分页） */
export function listContact(supplierId: string): Promise<TableDataInfo<SupplierContact[]>> {
  return request({ url: '/supplier/contact/list', method: 'get', params: { supplierId } })
}

/** 查询联系人详情 */
export function getContact(id: string): Promise<AjaxResult<SupplierContact>> {
  return request({ url: '/supplier/contact/' + id, method: 'get' })
}

/** 新增联系人（设为主要联系人时自动降级其他联系人） */
export function addContact(data: SupplierContact): Promise<AjaxResult> {
  return request({ url: '/supplier/contact', method: 'post', data })
}

/** 修改联系人（归属供应商不可变更） */
export function updateContact(data: SupplierContact): Promise<AjaxResult> {
  return request({ url: '/supplier/contact', method: 'put', data })
}

/** 删除联系人（逻辑删除） */
export function delContact(id: string | string[]): Promise<AjaxResult> {
  return request({ url: '/supplier/contact/' + id, method: 'delete' })
}