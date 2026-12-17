import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { HrmContract, HrmContractQuery, HrmContractSaveDTO, HrmContractUpdateDTO } from '@/types/api/hrm'

/** 查询劳动合同分页列表 */
export function listContract(query: HrmContractQuery): Promise<TableDataInfo<HrmContract[]>> {
  return request({ url: '/hrm/employee-contract/list', method: 'get', params: query })
}

/** 查询劳动合同详情 */
export function getContract(id: string): Promise<AjaxResult<HrmContract>> {
  return request({ url: '/hrm/employee-contract/' + id, method: 'get' })
}

/** 新增劳动合同（合同号服务端取号 "HT"+雪花ID） */
export function addContract(data: HrmContractSaveDTO): Promise<AjaxResult<HrmContract>> {
  return request({ url: '/hrm/employee-contract', method: 'post', data })
}

/** 修改劳动合同（合同号/员工/用工关系冻结） */
export function updateContract(data: HrmContractUpdateDTO): Promise<AjaxResult<HrmContract>> {
  return request({ url: '/hrm/employee-contract', method: 'put', data })
}

/** 删除劳动合同（逻辑删除） */
export function delContract(id: string): Promise<AjaxResult> {
  return request({ url: '/hrm/employee-contract/' + id, method: 'delete' })
}
