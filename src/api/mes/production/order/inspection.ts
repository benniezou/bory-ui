import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  ProdInspPlan,
  ProdInspPlanHistory,
  ProdInspPlanQueryParams,
  ProdInspPlanSaveDTO,
  ProdInspTask,
  ProdInspTaskDetailVO,
  ProdInspTaskQueryParams,
  ProdInspTaskStats,
  ProdInspTaskSubmitDTO,
} from '@/types/api/mes/production/order/inspection'

// ==================== 巡检计划 ====================

/** 查询巡检计划分页列表 */
export function listInspPlan(query: ProdInspPlanQueryParams): Promise<TableDataInfo<ProdInspPlan[]>> {
  return request({ url: '/production/inspection/plan/list', method: 'get', params: query })
}

/** 查询巡检计划详情 */
export function getInspPlan(id: string): Promise<AjaxResult<ProdInspPlan>> {
  return request({ url: '/production/inspection/plan/' + id, method: 'get' })
}

/** 新建巡检计划（编码中心发号，启用时立即生成未来 24h 任务） */
export function addInspPlan(data: ProdInspPlanSaveDTO): Promise<AjaxResult<string>> {
  return request({ url: '/production/inspection/plan', method: 'post', data })
}

/** 修改巡检计划 */
export function updateInspPlan(data: ProdInspPlanSaveDTO): Promise<AjaxResult> {
  return request({ url: '/production/inspection/plan', method: 'put', data })
}

/** 批量删除巡检计划（启用中的计划需先停用） */
export function delInspPlan(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/production/inspection/plan/' + ids, method: 'delete' })
}

/** 启用/停用巡检计划（status=ENABLED/DISABLED） */
export function changeInspPlanStatus(id: string, status: string): Promise<AjaxResult> {
  return request({ url: '/production/inspection/plan/status/' + id, method: 'put', params: { status } })
}

/** 计划变更历史（版本倒序） */
export function listInspPlanHistory(id: string): Promise<AjaxResult<ProdInspPlanHistory[]>> {
  return request({ url: '/production/inspection/plan/history/' + id, method: 'get' })
}

/** 排程预览：未来 N 小时（默认 24，上限 168）的执行时间点 */
export function previewInspPlanSchedule(id: string, hours?: number): Promise<AjaxResult<string[]>> {
  return request({ url: '/production/inspection/plan/preview/' + id, method: 'get', params: { hours } })
}

// ==================== 巡检任务 ====================

/** 查询巡检任务分页列表 */
export function listInspTask(query: ProdInspTaskQueryParams): Promise<TableDataInfo<ProdInspTask[]>> {
  return request({ url: '/production/inspection/task/list', method: 'get', params: query })
}

/** 查询巡检任务详情（主档 + 检验标准名称 + 实测明细） */
export function getInspTask(id: string): Promise<AjaxResult<ProdInspTaskDetailVO>> {
  return request({ url: '/production/inspection/task/' + id, method: 'get' })
}

/** 暂存现场实测值（任务转执行中） */
export function saveInspTaskDraft(id: string, data: ProdInspTaskSubmitDTO): Promise<AjaxResult> {
  return request({ url: '/production/inspection/task/draft/' + id, method: 'post', data })
}

/** 提交巡检任务（服务端重算判定，不合格联动生成 NCR） */
export function submitInspTask(id: string, data: ProdInspTaskSubmitDTO): Promise<AjaxResult> {
  return request({ url: '/production/inspection/task/submit/' + id, method: 'post', data })
}

/** 取消巡检任务 */
export function cancelInspTask(id: string): Promise<AjaxResult> {
  return request({ url: '/production/inspection/task/cancel/' + id, method: 'put' })
}

/** 任务中心顶部统计 */
export function getInspTaskStats(): Promise<AjaxResult<ProdInspTaskStats>> {
  return request({ url: '/production/inspection/task/stats', method: 'get' })
}
