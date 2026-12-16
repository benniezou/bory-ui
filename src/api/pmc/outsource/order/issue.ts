import request from '@/utils/request'
import type { AjaxResult, TableDataInfo } from '@/types'
import type {
  OsMaterialIssue,
  OsMaterialIssueDetailVO,
  OsIssueForm,
} from '@/types/api/pmc/outsource/order/issue'

/** 查询发料单分页列表 */
export function listIssue(query: Record<string, any>): Promise<TableDataInfo<OsMaterialIssue[]>> {
  return request({ url: '/outsource/issues/list', method: 'get', params: query })
}

/** 查询发料单详情 */
export function getIssue(id: string): Promise<AjaxResult<OsMaterialIssueDetailVO>> {
  return request({ url: `/outsource/issues/${id}`, method: 'get' })
}

/** 新增发料单 */
export function addIssue(data: OsIssueForm): Promise<AjaxResult<string>> {
  return request({ url: '/outsource/issues', method: 'post', data })
}

/** 修改发料单 */
export function updateIssue(id: string, data: OsIssueForm): Promise<AjaxResult<string>> {
  return request({ url: `/outsource/issues/${id}`, method: 'put', data })
}

/** 删除发料单 */
export function delIssue(id: string): Promise<AjaxResult> {
  return request({ url: `/outsource/issues/${id}`, method: 'delete' })
}

/** 确认发料 */
export function confirmIssue(id: string): Promise<AjaxResult> {
  return request({ url: `/outsource/issues/${id}/confirm`, method: 'post' })
}
