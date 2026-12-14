import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { HrmEmployment, HrmEmploymentEndDTO, HrmEmploymentQuery, HrmEmploymentSaveDTO } from '@/types/api/hrm'

/** 查询用工关系分页列表 */
export function listEmployment(query: HrmEmploymentQuery): Promise<TableDataInfo<HrmEmployment[]>> {
  return request({ url: '/hrm/employment/list', method: 'get', params: query })
}

/** 查询用工关系详情 */
export function getEmployment(id: string): Promise<AjaxResult<HrmEmployment>> {
  return request({ url: '/hrm/employment/' + id, method: 'get' })
}

/** 新增用工关系（用工编号服务端按 EMPLOYMENT 序列取号） */
export function addEmployment(data: HrmEmploymentSaveDTO): Promise<AjaxResult<HrmEmployment>> {
  return request({ url: '/hrm/employment', method: 'post', data })
}

/** 修改用工关系（类型/来源/结算对象创建后冻结） */
export function updateEmployment(data: HrmEmploymentSaveDTO): Promise<AjaxResult<HrmEmployment>> {
  return request({ url: '/hrm/employment', method: 'put', data })
}

/** 结束用工关系（置 ENDED，不做物理删除） */
export function endEmployment(data: HrmEmploymentEndDTO): Promise<AjaxResult> {
  return request({ url: '/hrm/employment/end', method: 'put', data })
}
