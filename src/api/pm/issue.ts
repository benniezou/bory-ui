import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { PmIssue, PmIssueForm, PmIssueQuery, PmIssueStatusForm } from '@/types/api/pm/issue'

/** 问题分页列表（权限 pm:issue:list） */
export function listIssue(query: PmIssueQuery): Promise<TableDataInfo<PmIssue>> {
  return request({ url: '/pm/issue/list', method: 'get', params: query })
}

/** 项目下全部问题（不分页，可带状态过滤；权限 pm:issue:query） */
export function listProjectIssues(projectId: string, status?: string): Promise<AjaxResult<PmIssue[]>> {
  return request({ url: '/pm/issue/project/' + projectId, method: 'get', params: { status } })
}

/** 问题详情（权限 pm:issue:query） */
export function getIssue(id: string): Promise<AjaxResult<PmIssue>> {
  return request({ url: '/pm/issue/' + id, method: 'get' })
}

/** 新增问题（返回问题ID；编号由服务端发号，初始状态 OPEN） */
export function addIssue(data: PmIssueForm): Promise<AjaxResult<string>> {
  return request({ url: '/pm/issue', method: 'post', data })
}

/** 修改问题（需回传 version；已关闭/已取消的问题服务端拒绝修改） */
export function updateIssue(data: PmIssueForm): Promise<AjaxResult> {
  return request({ url: '/pm/issue', method: 'put', data })
}

/** 删除问题（仅待处理/已取消，权限 pm:issue:remove） */
export function delIssue(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/pm/issue/' + ids, method: 'delete' })
}

/** 问题状态流转（状态机由服务端校验；权限 pm:issue:close） */
export function changeIssueStatus(id: string, data: PmIssueStatusForm): Promise<AjaxResult> {
  return request({ url: '/pm/issue/' + id + '/status', method: 'post', data })
}
