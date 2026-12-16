import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  ProjectGateReview,
  ProjectGateReviewQuery,
  ProjectGateReviewSaveForm,
} from '@/types/api/plm/phase'

/** 阶段评审分页列表 */
export function listGateReview(query: ProjectGateReviewQuery): Promise<TableDataInfo<ProjectGateReview>> {
  return request({ url: '/pm/gate/list', method: 'get', params: query })
}

/** 项目下全部评审履历 */
export function listProjectGateReviews(projectId: string): Promise<AjaxResult<ProjectGateReview[]>> {
  return request({ url: '/pm/gate/project/' + projectId, method: 'get' })
}

/** 阶段下全部评审履历 */
export function listPhaseGateReviews(phaseId: string): Promise<AjaxResult<ProjectGateReview[]>> {
  return request({ url: '/pm/gate/phase/' + phaseId, method: 'get' })
}

/** 评审详情 */
export function getGateReview(id: string): Promise<AjaxResult<ProjectGateReview>> {
  return request({ url: '/pm/gate/' + id, method: 'get' })
}

/** 提交阶段评审（PASS/CONDITIONAL_PASS 联动阶段 allow_next_phase） */
export function submitGateReview(data: ProjectGateReviewSaveForm): Promise<AjaxResult<string>> {
  return request({ url: '/pm/gate', method: 'post', data })
}
