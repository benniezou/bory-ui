import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  MrpPlan,
  MrpPlanQueryParams,
  MrpPlanRun,
  MrpRunQueryParams,
} from '@/types/api/production/mrpPlan'

/** 查询 MRP 计划分页列表（带最近成功批次信息） */
export function listMrpPlan(query: MrpPlanQueryParams): Promise<TableDataInfo<MrpPlan[]>> {
  return request({ url: '/production/mrp/plan/list', method: 'get', params: query })
}

/** 查询计划详情 */
export function getMrpPlan(id: string): Promise<AjaxResult<MrpPlan>> {
  return request({ url: '/production/mrp/plan/' + id, method: 'get' })
}

/** 新建计划（计划号由后端发号，状态默认 ACTIVE） */
export function addMrpPlan(data: MrpPlan): Promise<AjaxResult<MrpPlan>> {
  return request({ url: '/production/mrp/plan', method: 'post', data })
}

/** 修改计划（名称/状态/展望期/备注，计划号不可改） */
export function updateMrpPlan(data: MrpPlan): Promise<AjaxResult> {
  return request({ url: '/production/mrp/plan', method: 'put', data })
}

/** 批量删除计划（有批次记录的计划会被拒绝，请改为停用） */
export function delMrpPlan(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/production/mrp/plan/' + ids, method: 'delete' })
}

/** 立即运算：同步执行全量净需求运算，返回完整批次（含统计与起止时间） */
export function runMrpPlan(id: string): Promise<AjaxResult<MrpPlanRun>> {
  return request({ url: `/production/mrp/plan/${id}/run`, method: 'post' })
}

/** 查询批次分页列表（按计划/状态过滤，开始时间倒序） */
export function listMrpRun(query: MrpRunQueryParams): Promise<TableDataInfo<MrpPlanRun[]>> {
  return request({ url: '/production/mrp/run/list', method: 'get', params: query })
}

/** 查询批次详情（含失败原因） */
export function getMrpRun(id: string): Promise<AjaxResult<MrpPlanRun>> {
  return request({ url: '/production/mrp/run/' + id, method: 'get' })
}
