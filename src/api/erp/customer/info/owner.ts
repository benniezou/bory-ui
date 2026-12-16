import request from '@/utils/request'
import type { AjaxResult, TableDataInfo } from '@/types'
import type { Customer, CustomerOwner } from '@/types/api/erp/customer/info'

// ==================== 客户负责人 ====================

/** 查询指定客户的负责人履历（不分页，按接任时间倒序） */
export function listOwner(customerId: string): Promise<TableDataInfo<CustomerOwner[]>> {
  return request({ url: '/customer/owner/list', method: 'get', params: { customerId } })
}

/**
 * 移交客户负责人
 *
 * @param data id=客户ID；ownerUserId 为空表示退回公海池
 */
export function assignOwner(data: Customer): Promise<AjaxResult> {
  return request({ url: '/customer/owner/assign', method: 'put', data })
}
