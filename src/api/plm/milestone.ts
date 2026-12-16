import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  ProjectMilestone,
  ProjectMilestoneQuery,
  ProjectMilestoneSaveForm,
  ProjectMilestoneStatusForm,
} from '@/types/api/plm/phase'

/** 里程碑分页列表 */
export function listMilestone(query: ProjectMilestoneQuery): Promise<TableDataInfo<ProjectMilestone>> {
  return request({ url: '/pm/milestone/list', method: 'get', params: query })
}

/** 项目下全部里程碑（不分页） */
export function listProjectMilestones(projectId: string): Promise<AjaxResult<ProjectMilestone[]>> {
  return request({ url: '/pm/milestone/project/' + projectId, method: 'get' })
}

/** 里程碑详情 */
export function getMilestone(id: string): Promise<AjaxResult<ProjectMilestone>> {
  return request({ url: '/pm/milestone/' + id, method: 'get' })
}

/** 新增里程碑（返回ID） */
export function addMilestone(data: ProjectMilestoneSaveForm): Promise<AjaxResult<string>> {
  return request({ url: '/pm/milestone', method: 'post', data })
}

/** 修改里程碑（需回传 version） */
export function updateMilestone(data: ProjectMilestoneSaveForm): Promise<AjaxResult> {
  return request({ url: '/pm/milestone', method: 'put', data })
}

/** 删除里程碑 */
export function delMilestone(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/pm/milestone/' + ids, method: 'delete' })
}

/** 里程碑状态流转（PENDING/ACHIEVED/MISSED/CANCELLED） */
export function changeMilestoneStatus(id: string, data: ProjectMilestoneStatusForm): Promise<AjaxResult> {
  return request({ url: '/pm/milestone/' + id + '/status', method: 'post', data })
}
