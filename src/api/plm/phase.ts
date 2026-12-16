import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { ProjectPhase, ProjectPhaseGateForm, ProjectPhaseQuery, ProjectPhaseSaveForm } from '@/types/api/plm/phase'

/** 阶段分页列表 */
export function listPhase(query: ProjectPhaseQuery): Promise<TableDataInfo<ProjectPhase>> {
  return request({ url: '/pm/phase/list', method: 'get', params: query })
}

/** 项目下全部阶段（按顺序，不分页） */
export function listProjectPhases(projectId: string): Promise<AjaxResult<ProjectPhase[]>> {
  return request({ url: '/pm/phase/project/' + projectId, method: 'get' })
}

/** 阶段详情 */
export function getPhase(id: string): Promise<AjaxResult<ProjectPhase>> {
  return request({ url: '/pm/phase/' + id, method: 'get' })
}

/** 新增阶段（返回阶段ID） */
export function addPhase(data: ProjectPhaseSaveForm): Promise<AjaxResult<string>> {
  return request({ url: '/pm/phase', method: 'post', data })
}

/** 修改阶段（需回传 version） */
export function updatePhase(data: ProjectPhaseSaveForm): Promise<AjaxResult> {
  return request({ url: '/pm/phase', method: 'put', data })
}

/** 删除阶段 */
export function delPhase(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/pm/phase/' + ids, method: 'delete' })
}

/** 开始阶段 */
export function startPhase(id: string): Promise<AjaxResult> {
  return request({ url: '/pm/phase/' + id + '/start', method: 'post' })
}

/** 完成阶段（需评审门禁满足） */
export function completePhase(id: string): Promise<AjaxResult> {
  return request({ url: '/pm/phase/' + id + '/complete', method: 'post' })
}

/** 登记阶段评审结果（联动 allow_next_phase） */
export function updatePhaseGate(id: string, data: ProjectPhaseGateForm): Promise<AjaxResult> {
  return request({ url: '/pm/phase/' + id + '/gate', method: 'put', data })
}
