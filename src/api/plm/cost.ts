import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { ProjectCost, ProjectCostQuery } from '@/types/api/plm/cost'

/** 成本分页（beginDate/endDate 为 yyyy-MM-dd，按 cost_date 过滤） */
export function listCost(query: ProjectCostQuery): Promise<TableDataInfo<ProjectCost>> {
  const { beginDate, endDate, ...rest } = query
  return request({ url: '/pm/cost/list', method: 'get', params: { ...rest, beginDate, endDate } })
}

/** 成本详情 */
export function getCost(id: string): Promise<AjaxResult<ProjectCost>> {
  return request({ url: '/pm/cost/' + id, method: 'get' })
}

/** 新增成本（服务端按币种/日期快照汇率并折算本位币） */
export function addCost(data: ProjectCost): Promise<AjaxResult<string>> {
  return request({ url: '/pm/cost', method: 'post', data })
}

/** 修改成本（仅草稿，需回传 version；金额类变更重算汇率快照） */
export function updateCost(data: ProjectCost): Promise<AjaxResult> {
  return request({ url: '/pm/cost', method: 'put', data })
}

/** 删除成本（仅草稿） */
export function delCost(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/pm/cost/' + ids, method: 'delete' })
}

/** 确认成本（草稿→已确认） */
export function confirmCost(id: string): Promise<AjaxResult> {
  return request({ url: '/pm/cost/' + id + '/confirm', method: 'post' })
}

/** 作废成本（草稿/已确认→已作废，需原因） */
export function voidCost(id: string, reason?: string): Promise<AjaxResult> {
  return request({ url: '/pm/cost/' + id + '/void', method: 'post', params: { reason } })
}
