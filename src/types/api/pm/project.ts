import type { BaseEntity, PageDomain } from '../common'

/** 项目主档（表 pm_project） */
export interface PmProject extends BaseEntity {
  id?: string
  companyId?: string
  /** 项目编号（创建时由编码中心发号） */
  projectNo?: string
  projectName?: string
  /** 项目分类编码 */
  projectTypeCode?: string
  /** 项目来源：字典 erp_pm_project_source */
  projectSource?: string
  customerId?: string
  /** 客户编码快照 */
  customerCode?: string
  /** 客户名称快照 */
  customerName?: string
  customerContactId?: string
  productId?: string
  productCode?: string
  productName?: string
  ownerUserId?: string
  ownerDeptId?: string
  /** 优先级：字典 erp_pm_priority */
  priority?: string
  /** 项目状态：字典 erp_pm_project_status */
  status?: string
  /** 核算本位币 */
  baseCurrency?: string
  planStartDate?: string
  planEndDate?: string
  actualStartDate?: string
  actualEndDate?: string
  /** 项目进度 0-100（按任务加权汇总） */
  progressPercent?: number
  /** 结项状态：字典 erp_pm_closure_status */
  closureStatus?: string
  closedAt?: string
  closedBy?: string
  closureRecordId?: string
  description?: string
  updateByName?: string
  version?: number
}

/** 项目分页查询参数（服务端仅消费以下字段） */
export interface PmProjectQuery extends PageDomain {
  projectNo?: string
  projectName?: string
  projectTypeCode?: string
  customerId?: string
  ownerUserId?: string
  status?: string
  priority?: string
}

/** 项目状态变更表单 */
export interface PmProjectStatusForm {
  /** SUBMIT/PAUSE/RESUME/CANCEL */
  action: string
  reason?: string
}

/** 项目状态履历 */
export interface PmProjectStatusLog {
  id?: string
  projectId?: string
  fromStatus?: string
  toStatus?: string
  /** 字典 erp_pm_status_action */
  actionCode?: string
  reason?: string
  operatorUserId?: string
  operatedAt?: string
  traceId?: string
}

/** 项目概览统计 */
export interface PmProjectOverview {
  taskTotal?: number
  taskCompleted?: number
  taskInProgress?: number
  taskBlocked?: number
  memberCount?: number
  openIssueCount?: number
  deliverableTotal?: number
  deliverableDelivered?: number
  confirmedCostAmount?: number
  /** 生效预算总额；无生效预算时为 null */
  budgetTotalAmount?: number | null
  closureStatus?: string
}

/** 项目里程碑（表 pm_project_milestone） */
export interface PmMilestone extends BaseEntity {
  id?: string
  projectId?: string
  phaseId?: string
  milestoneCode?: string
  milestoneName?: string
  plannedDate?: string
  actualDate?: string
  ownerUserId?: string
  /** 字典 erp_pm_milestone_status */
  status?: string
  acceptanceDesc?: string
}

/** 项目阶段（表 pm_project_phase） */
export interface PmPhase extends BaseEntity {
  id?: string
  projectId?: string
  phaseCode?: string
  phaseName?: string
  phaseOrder?: number
  /** 字典 erp_pm_phase_status */
  status?: string
  plannedStartDate?: string
  plannedEndDate?: string
  actualStartDate?: string
  actualEndDate?: string
  ownerUserId?: string
  progressPercent?: number
  gateRequired?: number
  /** 字典 erp_pm_gate_result */
  gateResult?: string
  gateRemark?: string
  completionCriteria?: string
  allowNextPhase?: number
}

/** 项目成员（表 pm_project_member） */
export interface PmProjectMember extends BaseEntity {
  id?: string
  projectId?: string
  userId?: string
  employeeId?: string
  memberDeptId?: string
  /** 字典 erp_pm_project_member_role */
  roleCode?: string
  responsibility?: string
  isPrimary?: number
  joinDate?: string
  leaveDate?: string
  /** 字典 erp_pm_project_member_status */
  memberStatus?: string
}
