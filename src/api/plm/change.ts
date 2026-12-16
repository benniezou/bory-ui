import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { ProjectChange, ProjectChangeForm, ProjectChangeQuery, ProjectChangeStatusForm } from '@/types/api/plm/change'

/** 变更分页列表（库内无 pm:change:* 权限种子，读写复用 pm:project:query） */
export function listChange(query: ProjectChangeQuery): Promise<TableDataInfo<ProjectChange>> {
  return request({ url: '/pm/change/list', method: 'get', params: query })
}

/** 项目下全部变更（不分页；权限 pm:project:query） */
export function listProjectChanges(projectId: string): Promise<AjaxResult<ProjectChange[]>> {
  return request({ url: '/pm/change/project/' + projectId, method: 'get' })
}

/** 变更详情（权限 pm:project:query） */
export function getChange(id: string): Promise<AjaxResult<ProjectChange>> {
  return request({ url: '/pm/change/' + id, method: 'get' })
}

/** 新增变更（返回变更ID；编号由服务端发号，状态取字典默认值 DRAFT；权限 pm:project:edit） */
export function addChange(data: ProjectChangeForm): Promise<AjaxResult<string>> {
  return request({ url: '/pm/change', method: 'post', data })
}

/** 修改变更（仅草稿/已驳回，需回传 version；权限 pm:project:edit） */
export function updateChange(data: ProjectChangeForm): Promise<AjaxResult> {
  return request({ url: '/pm/change', method: 'put', data })
}

/** 删除变更（仅草稿/已取消；权限 pm:project:edit） */
export function delChange(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/pm/change/' + ids, method: 'delete' })
}

/** 变更状态流转（服务端校验状态机；批准只记录 effectiveAt，不回写项目） */
export function changeChangeStatus(id: string, data: ProjectChangeStatusForm): Promise<AjaxResult> {
  return request({ url: '/pm/change/' + id + '/status', method: 'post', data })
}
