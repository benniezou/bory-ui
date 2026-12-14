import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  HrmTeamAssignment,
  HrmTeamAssignmentQuery,
  HrmTeamAssignmentSaveDTO,
  HrmTeamAssignmentUpdateDTO
} from '@/types/api/hrm'

/** 查询班组派工分页列表 */
export function listTeamAssignment(query: HrmTeamAssignmentQuery): Promise<TableDataInfo<HrmTeamAssignment[]>> {
  return request({ url: '/hrm/employee-team-assignment/list', method: 'get', params: query })
}

/** 查询班组派工详情 */
export function getTeamAssignment(id: string): Promise<AjaxResult<HrmTeamAssignment>> {
  return request({ url: '/hrm/employee-team-assignment/' + id, method: 'get' })
}

/** 新增班组派工（productionTeamId 仅逻辑引用生产模块班组） */
export function addTeamAssignment(data: HrmTeamAssignmentSaveDTO): Promise<AjaxResult<HrmTeamAssignment>> {
  return request({ url: '/hrm/employee-team-assignment', method: 'post', data })
}

/** 修改班组派工（员工/用工关系冻结） */
export function updateTeamAssignment(data: HrmTeamAssignmentUpdateDTO): Promise<AjaxResult<HrmTeamAssignment>> {
  return request({ url: '/hrm/employee-team-assignment', method: 'put', data })
}

/** 删除班组派工（逻辑删除） */
export function delTeamAssignment(id: string): Promise<AjaxResult> {
  return request({ url: '/hrm/employee-team-assignment/' + id, method: 'delete' })
}
