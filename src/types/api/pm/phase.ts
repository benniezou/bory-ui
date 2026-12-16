import type { PageDomain } from '../common'
import type { ProjectPhase, ProjectMilestone, ProjectMember } from './project'

export type { ProjectPhase, ProjectMilestone, ProjectMember }

/** 阶段新增/编辑表单（编号/顺序不传由服务端发号） */
export interface ProjectPhaseSaveForm {
  id?: string
  version?: number
  projectId?: string
  phaseCode?: string
  phaseName?: string
  phaseOrder?: number
  plannedStartDate?: string
  plannedEndDate?: string
  ownerUserId?: string
  progressPercent?: number
  /** 1 需要评审 / 0 不需要 */
  gateRequired?: number
  /** 字典 erp_pm_gate_result */
  gateResult?: string
  gateRemark?: string
  completionCriteria?: string
  remark?: string
}

/** 阶段评审结果登记表单 */
export interface ProjectPhaseGateForm {
  gateResult?: string
  gateRemark?: string
}

/** 阶段分页查询参数 */
export interface ProjectPhaseQuery extends PageDomain {
  projectId?: string
  status?: string
  phaseCode?: string
  phaseName?: string
}

/** 里程碑新增/编辑表单 */
export interface ProjectMilestoneSaveForm {
  id?: string
  version?: number
  projectId?: string
  phaseId?: string
  milestoneCode?: string
  milestoneName?: string
  plannedDate?: string
  ownerUserId?: string
  acceptanceDesc?: string
  remark?: string
}

/** 里程碑状态流转表单 */
export interface ProjectMilestoneStatusForm {
  status: string
  actualDate?: string
  remark?: string
}

/** 里程碑分页查询参数 */
export interface ProjectMilestoneQuery extends PageDomain {
  projectId?: string
  phaseId?: string
  status?: string
  milestoneCode?: string
  milestoneName?: string
}

/** 项目成员新增/编辑表单 */
export interface ProjectMemberSaveForm {
  id?: string
  version?: number
  projectId?: string
  userId?: string
  roleCode?: string
  responsibility?: string
  isPrimary?: number
  joinDate?: string
  remark?: string
}

/** 阶段评审履历（表 pm_project_gate_review） */
export interface ProjectGateReview {
  id?: string
  projectId?: string
  phaseId?: string
  reviewNo?: string
  /** 字典 erp_pm_gate_review_type：ENTRY/EXIT/ADHOC */
  reviewType?: string
  /** 字典 erp_pm_gate_result */
  reviewResult?: string
  reviewSummary?: string
  reviewerUserId?: string
  reviewedAt?: string
  conditionItems?: string
  nextPhaseAllowed?: number
  createBy?: string
  gmtCreate?: string
  remark?: string
  version?: number
}

/** 阶段评审提交表单 */
export interface ProjectGateReviewSaveForm {
  projectId?: string
  phaseId?: string
  reviewType?: string
  reviewResult?: string
  reviewSummary?: string
  reviewerUserId?: string
  reviewedAt?: string
  conditionItems?: string
  remark?: string
}

/** 阶段评审分页查询参数 */
export interface ProjectGateReviewQuery extends PageDomain {
  projectId?: string
  phaseId?: string
  reviewType?: string
  reviewResult?: string
}
