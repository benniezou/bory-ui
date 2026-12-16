import request from '@/utils/request'
import type { AjaxResult, TableDataInfo } from '@/types'
import type {
  ContractLineOption,
  CustomerContract,
  CustomerContractQueryParams,
} from '@/types/api/erp/customer/contract'

// ==================== 客户合约 ====================

/** 查询合约分页列表（查询前服务端刷新过期状态） */
export function listContract(query: CustomerContractQueryParams): Promise<TableDataInfo<CustomerContract[]>> {
  return request({ url: '/customer/contract/list', method: 'get', params: query })
}

/** 查询客户当前有效合约行选项（剩余额度 > 0），供销售下单选择 */
export function listContractLineOptions(customerId: string, materialId?: string): Promise<AjaxResult<ContractLineOption[]>> {
  return request({ url: '/customer/contract/line-options', method: 'get', params: { customerId, materialId } })
}

/** 查询合约详情（含明细与实时占用） */
export function getContract(id: string): Promise<AjaxResult<CustomerContract>> {
  return request({ url: '/customer/contract/' + id, method: 'get' })
}

/** 新建草稿合约（系统合约号由编码中心发号，返回新ID） */
export function addContract(data: CustomerContract): Promise<AjaxResult<string>> {
  return request({ url: '/customer/contract', method: 'post', data })
}

/** 修改草稿合约（明细行服务端重建） */
export function updateContract(data: CustomerContract): Promise<AjaxResult> {
  return request({ url: '/customer/contract', method: 'put', data })
}

/** 删除草稿合约 */
export function delContract(id: string): Promise<AjaxResult> {
  return request({ url: '/customer/contract/' + id, method: 'delete' })
}

/** 激活合约（草稿 → 生效中） */
export function activateContract(id: string): Promise<AjaxResult> {
  return request({ url: '/customer/contract/activate/' + id, method: 'put' })
}

/** 终止合约（生效中/已到期 → 已终止） */
export function terminateContract(id: string): Promise<AjaxResult> {
  return request({ url: '/customer/contract/terminate/' + id, method: 'put' })
}
