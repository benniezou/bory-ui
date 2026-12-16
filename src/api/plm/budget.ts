import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  ProjectBudget,
  ProjectBudgetAllocationForm,
  ProjectBudgetChangeForm,
  ProjectBudgetChangeQuery,
  ProjectBudgetChangeRecord,
  ProjectBudgetDetail,
  ProjectBudgetForm,
  ProjectBudgetQuery,
} from '@/types/api/plm/budget'

/** 预算分页列表 */
export function listBudget(query: ProjectBudgetQuery): Promise<TableDataInfo<ProjectBudget>> {
  return request({ url: '/pm/budget/list', method: 'get', params: query })
}

/** 预算详情（主档 + 明细 + 阶段/月度分配） */
export function getBudget(id: string): Promise<AjaxResult<ProjectBudgetDetail>> {
  return request({ url: '/pm/budget/' + id, method: 'get' })
}

/** 新增预算（一项目一预算；明细整表提交，总额服务端重算） */
export function addBudget(data: ProjectBudgetForm): Promise<AjaxResult<string>> {
  return request({ url: '/pm/budget', method: 'post', data })
}

/** 修改预算（仅草稿；明细整表替换；需回传 version） */
export function updateBudget(data: ProjectBudgetForm): Promise<AjaxResult> {
  return request({ url: '/pm/budget', method: 'put', data })
}

/** 删除预算（仅草稿） */
export function delBudget(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/pm/budget/' + ids, method: 'delete' })
}

/** 预算生效（草稿→生效） */
export function activateBudget(id: string): Promise<AjaxResult> {
  return request({ url: '/pm/budget/' + id + '/activate', method: 'post' })
}

/** 预算冻结（生效→冻结，原因写入备注） */
export function freezeBudget(id: string, reason?: string): Promise<AjaxResult> {
  return request({ url: '/pm/budget/' + id + '/freeze', method: 'post', params: { reason } })
}

/** 维护单条明细的阶段/月度分配（整体替换该明细切片） */
export function saveBudgetAllocation(
  budgetId: string,
  data: ProjectBudgetAllocationForm,
): Promise<AjaxResult> {
  return request({ url: '/pm/budget/' + budgetId + '/allocation', method: 'put', data })
}

/** 预算调整（生效预算整表替换明细、版本自增，返回调整记录ID） */
export function changeBudget(id: string, data: ProjectBudgetChangeForm): Promise<AjaxResult<string>> {
  return request({ url: '/pm/budget/' + id + '/change', method: 'post', data })
}

/** 预算调整履历分页 */
export function listBudgetChanges(query: ProjectBudgetChangeQuery): Promise<TableDataInfo<ProjectBudgetChangeRecord>> {
  return request({ url: '/pm/budget/changes', method: 'get', params: query })
}
