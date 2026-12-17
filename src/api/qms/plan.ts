import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  QmsInspectionPlan,
  QmsInspectionPlanItem,
  QmsInspectionPlanScope,
  QmsPlanDetail,
  QmsPlanQueryParams,
  QmsPlanSaveDTO
} from '@/types/api/qms'

/** 查询检验方案分页列表 */
export function listPlan(query: QmsPlanQueryParams): Promise<TableDataInfo<QmsInspectionPlan[]>> {
  return request({ url: '/qms/plan/list', method: 'get', params: query })
}

/** 方案详情（含范围与项目） */
export function getPlan(id: string): Promise<AjaxResult<QmsPlanDetail>> {
  return request({ url: '/qms/plan/' + id, method: 'get' })
}

/** 方案项目列表 */
export function planItems(id: string): Promise<AjaxResult<QmsInspectionPlanItem[]>> {
  return request({ url: '/qms/plan/' + id + '/items', method: 'get' })
}

/** 方案范围列表 */
export function planScopes(id: string): Promise<AjaxResult<QmsInspectionPlanScope[]>> {
  return request({ url: '/qms/plan/' + id + '/scopes', method: 'get' })
}

/** 按对象匹配已发布方案 */
export function applicablePlan(params: {
  inspectionType: string
  materialId?: string
  processId?: string
  supplierId?: string
  equipmentId?: string
}): Promise<AjaxResult<QmsInspectionPlan>> {
  return request({ url: '/qms/plan/applicable', method: 'get', params })
}

/** 新建方案 */
export function addPlan(data: QmsPlanSaveDTO): Promise<AjaxResult> {
  return request({ url: '/qms/plan', method: 'post', data })
}

/** 修改方案（草稿可改） */
export function updatePlan(id: string, data: QmsPlanSaveDTO): Promise<AjaxResult> {
  return request({ url: '/qms/plan/' + id, method: 'put', data })
}

/** 删除方案 */
export function delPlan(id: string): Promise<AjaxResult> {
  return request({ url: '/qms/plan/' + id, method: 'delete' })
}

/** 发布方案 */
export function publishPlan(id: string): Promise<AjaxResult> {
  return request({ url: '/qms/plan/' + id + '/publish', method: 'post' })
}

/** 停用方案 */
export function obsoletePlan(id: string): Promise<AjaxResult> {
  return request({ url: '/qms/plan/' + id + '/obsolete', method: 'post' })
}

/** 基于旧版本创建新版本 */
export function newPlanVersion(id: string): Promise<AjaxResult> {
  return request({ url: '/qms/plan/' + id + '/new-version', method: 'post' })
}
