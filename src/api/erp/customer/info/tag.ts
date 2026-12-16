import request from '@/utils/request'
import type { AjaxResult, TableDataInfo } from '@/types'
import type { CustomerTag } from '@/types/api/erp/customer/info'

// ==================== 客户标签 ====================

/** 查询全部启用标签（按排序号） */
export function listTagOptions(): Promise<TableDataInfo<CustomerTag[]>> {
  return request({ url: '/customer/tag/options', method: 'get' })
}

/** 查询指定客户已绑定的标签 */
export function listCustomerTags(customerId: string): Promise<TableDataInfo<CustomerTag[]>> {
  return request({ url: '/customer/tag/list', method: 'get', params: { customerId } })
}
