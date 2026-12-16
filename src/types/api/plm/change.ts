import type { BaseEntity, PageDomain } from '../common'

/** 项目变更（表 pm_project_change） */
export interface ProjectChange extends BaseEntity {
  id?: string
  projectId?: string
  /** 变更编号（创建时由编码中心发号） */
  changeNo?: string
  /** 字典 erp_pm_change_type */
  changeType?: string
  changeReason?: string
  /** 变更前数据快照（JSON 文本） */
  beforeData?: string
  /** 变更后数据快照（JSON 文本） */
  afterData?: string
  /** 对交期、成本、品质和交付的影响分析 */
  impactAnalysis?: string
  applicantUserId?: string
  reviewerUserId?: string
  /** 字典 erp_pm_change_status */
  approvalStatus?: string
  /** 生效时间（LocalDateTime；APPROVED 时服务端写入） */
  effectiveAt?: string
  relatedRequirementId?: string
  relatedBomVersionId?: string
  relatedBudgetId?: string
  /** 审核意见 */
  reviewRemark?: string
  updateByName?: string
  version?: number
}

/** 变更分页查询参数（服务端仅消费以下字段） */
export interface ProjectChangeQuery extends PageDomain {
  projectId?: string
  applicantUserId?: string
  changeType?: string
  approvalStatus?: string
  /** 变更编号，模糊匹配 */
  changeNo?: string
}

/** 变更新增/修改表单（新增必填：projectId/changeType/changeReason；快照须为合法 JSON 文本） */
export interface ProjectChangeForm {
  id?: string
  /** 编辑时必填（乐观锁） */
  version?: number
  projectId?: string
  changeType?: string
  changeReason?: string
  beforeData?: string
  afterData?: string
  impactAnalysis?: string
  reviewerUserId?: string
  /** yyyy-MM-dd HH:mm:ss */
  effectiveAt?: string
  relatedRequirementId?: string
  relatedBomVersionId?: string
  relatedBudgetId?: string
  remark?: string
}

/** 变更状态流转表单（目标状态须在 DRAFT/SUBMITTED/APPROVED/REJECTED/CANCELLED 内且满足状态机） */
export interface ProjectChangeStatusForm {
  approvalStatus: string
  /** 审核意见 */
  reviewRemark?: string
}
