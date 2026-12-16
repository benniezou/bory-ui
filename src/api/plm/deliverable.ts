import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  ProjectDeliverable,
  ProjectDeliverableDeliverForm,
  ProjectDeliverableForm,
  ProjectDeliverableQuery,
  ProjectDeliverableReviewForm,
  ProjectPhaseOption,
} from '@/types/api/plm/deliverable'

/** 交付物分页列表（按交付物编号升序） */
export function listDeliverable(query: ProjectDeliverableQuery): Promise<TableDataInfo<ProjectDeliverable>> {
  return request({ url: '/pm/deliverable/list', method: 'get', params: query })
}

/** 交付物详情 */
export function getDeliverable(id: string): Promise<AjaxResult<ProjectDeliverable>> {
  return request({ url: '/pm/deliverable/' + id, method: 'get' })
}

/** 新增交付物（编号服务端发号，交付状态固定 PLANNED；返回交付物ID） */
export function addDeliverable(data: ProjectDeliverableForm): Promise<AjaxResult<string>> {
  return request({ url: '/pm/deliverable', method: 'post', data })
}

/** 修改交付物（需回传 version；交付状态不可在此修改） */
export function updateDeliverable(data: ProjectDeliverableForm): Promise<AjaxResult> {
  return request({ url: '/pm/deliverable', method: 'put', data })
}

/** 删除交付物（已交付/已验收服务端拒绝） */
export function delDeliverable(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/pm/deliverable/' + ids, method: 'delete' })
}

/** 审核交付物（APPROVED/REJECTED，驳回原因前端必填；需回传 version） */
export function reviewDeliverable(id: string, data: ProjectDeliverableReviewForm): Promise<AjaxResult> {
  return request({ url: '/pm/deliverable/' + id + '/review', method: 'post', data })
}

/** 交付确认（仅审核状态 APPROVED 可交付；服务端写 DELIVERED 与实际交付时间） */
export function deliverDeliverable(id: string, data: ProjectDeliverableDeliverForm): Promise<AjaxResult> {
  return request({ url: '/pm/deliverable/' + id + '/deliver', method: 'post', data })
}

/**
 * 项目阶段下拉（复用阶段台账 GET /pm/phase/project/{projectId}，权限 pm:project:query）
 * 仅用于交付物「所属阶段」选择与列表阶段名映射。
 */
export function listProjectPhase(projectId: string): Promise<AjaxResult<ProjectPhaseOption[]>> {
  return request({ url: '/pm/phase/project/' + projectId, method: 'get' })
}
