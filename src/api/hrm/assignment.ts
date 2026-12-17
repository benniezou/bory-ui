import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { HrmAssignment, HrmAssignmentQuery } from '@/types/api/hrm'

/**
 * 查询组织任职分页列表。
 * 任职写入口径由人事异动单（approve + execute）落库，本模块只提供只读查询面。
 */
export function listAssignment(query: HrmAssignmentQuery): Promise<TableDataInfo<HrmAssignment[]>> {
  return request({ url: '/hrm/employee-assignment/list', method: 'get', params: query })
}

/** 查询组织任职详情 */
export function getAssignment(id: string): Promise<AjaxResult<HrmAssignment>> {
  return request({ url: '/hrm/employee-assignment/' + id, method: 'get' })
}
