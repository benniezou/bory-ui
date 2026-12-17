import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  PmProject,
  PmProjectOverview,
  PmProjectQuery,
  PmProjectStatusForm,
  PmProjectStatusLog,
} from '@/types/api/pm/project'

/** 项目分页列表 */
export function listProject(query: PmProjectQuery): Promise<TableDataInfo<PmProject>> {
  return request({ url: '/pm/project/list', method: 'get', params: query })
}

/** 我的项目分页列表（负责人或有效成员） */
export function listMyProject(query: PmProjectQuery): Promise<TableDataInfo<PmProject>> {
  return request({ url: '/pm/project/my', method: 'get', params: query })
}

/** 项目详情 */
export function getProject(id: string): Promise<AjaxResult<PmProject>> {
  return request({ url: '/pm/project/' + id, method: 'get' })
}

/** 项目概览统计 */
export function getProjectOverview(id: string): Promise<AjaxResult<PmProjectOverview>> {
  return request({ url: '/pm/project/' + id + '/overview', method: 'get' })
}

/** 项目状态履历 */
export function getProjectStatusLog(id: string): Promise<AjaxResult<PmProjectStatusLog[]>> {
  return request({ url: '/pm/project/' + id + '/status-log', method: 'get' })
}

/** 新增项目（返回项目ID；编号由服务端发号） */
export function addProject(data: PmProject): Promise<AjaxResult<string>> {
  return request({ url: '/pm/project', method: 'post', data })
}

/** 修改项目（需回传 version） */
export function updateProject(data: PmProject): Promise<AjaxResult> {
  return request({ url: '/pm/project', method: 'put', data })
}

/** 删除项目（仅草稿/已取消且无下游数据） */
export function delProject(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/pm/project/' + ids, method: 'delete' })
}

/** 项目状态变更（SUBMIT/PAUSE/RESUME/CANCEL） */
export function changeProjectStatus(id: string, data: PmProjectStatusForm): Promise<AjaxResult> {
  return request({ url: '/pm/project/' + id + '/status', method: 'post', data })
}
