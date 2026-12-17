import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  AutoScheduleRequest,
  AutoScheduleResult,
  CreateOrderResult,
  MpsPlanOption,
  PmcSchedulePlan,
  PmcSchedulePlanQuery,
  PmcScheduleTask,
  WorkshopLoadRow,
} from '@/types/api/pmc/schedule'

/** 查询排程计划分页列表（计划号/名称模糊，状态/来源MPS精确，带任务计数） */
export function listSchedulePlan(query: PmcSchedulePlanQuery): Promise<TableDataInfo<PmcSchedulePlan[]>> {
  return request({ url: '/pmc/schedule/list', method: 'get', params: query })
}

/** 查询排程计划详情（含任务明细，行号升序） */
export function getSchedulePlan(id: string): Promise<AjaxResult<PmcSchedulePlan>> {
  return request({ url: '/pmc/schedule/' + id, method: 'get' })
}

/** 新建排程计划（计划号由编码中心发号，状态固定 DRAFT；展望期两端必填且 ≤ 366 天） */
export function addSchedulePlan(data: PmcSchedulePlan): Promise<AjaxResult<PmcSchedulePlan>> {
  return request({ url: '/pmc/schedule', method: 'post', data })
}

/** 修改排程计划（仅 DRAFT：名称/展望期/备注；有任务后禁改来源 MPS 计划） */
export function updateSchedulePlan(data: PmcSchedulePlan): Promise<AjaxResult> {
  return request({ url: '/pmc/schedule', method: 'put', data })
}

/** 删除排程计划（连带任务；已发布或有已建单任务会被拒绝） */
export function delSchedulePlan(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/pmc/schedule/' + ids, method: 'delete' })
}

/** 自动排程（幂等重排，仅 DRAFT；body 可空） */
export function autoSchedulePlan(id: string, data?: AutoScheduleRequest): Promise<AjaxResult<AutoScheduleResult>> {
  return request({ url: `/pmc/schedule/${id}/auto`, method: 'post', data: data ?? null })
}

/** 产能负荷矩阵（车间×日期，level=OVER/FULL/FREE；展望期 > 366 天后端会拒绝） */
export function getScheduleLoad(id: string): Promise<AjaxResult<WorkshopLoadRow[]>> {
  return request({ url: `/pmc/schedule/${id}/load`, method: 'get' })
}

/** 手工调整任务（仅 DRAFT 计划的 PENDING 任务；改车间/开工日/数量后后端按日历重算完工日与同日序号） */
export function updateScheduleTask(data: PmcScheduleTask): Promise<AjaxResult> {
  return request({ url: '/pmc/schedule/task', method: 'put', data })
}

/** 删除排程任务（已建生产工单的任务会被拒绝） */
export function delScheduleTask(ids: string | string[]): Promise<AjaxResult<number>> {
  return request({ url: '/pmc/schedule/task/' + ids, method: 'delete' })
}

/** 发布计划 DRAFT→PUBLISHED（无任务或任务日期越出展望期会被拒绝） */
export function publishSchedulePlan(id: string): Promise<AjaxResult> {
  return request({ url: `/pmc/schedule/${id}/publish`, method: 'put' })
}

/** 由排程任务生成 DRAFT 生产工单（计划须已发布；taskIds 空=全部 PENDING 任务；只建草稿不下达） */
export function createScheduleOrders(id: string, taskIds?: string[]): Promise<AjaxResult<CreateOrderResult>> {
  return request({ url: `/pmc/schedule/${id}/create-order`, method: 'post', data: taskIds && taskIds.length ? taskIds : null })
}

/** 来源 MPS 计划下拉（复用 /pmc/mps/list，需 pmc:mps:list 权限；无权限时调用方自行降级） */
export function listMpsPlanOptions(query?: Record<string, any>): Promise<TableDataInfo<MpsPlanOption[]>> {
  return request({ url: '/pmc/mps/list', method: 'get', params: { pageNum: 1, pageSize: 100, status: 'APPROVED', ...query } })
}
