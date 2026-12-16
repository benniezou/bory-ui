import type { BaseEntity, PageDomain } from '../common'

/**
 * 研发项目扩展档（表 pm_project_rd_profile）
 *
 * 一个项目仅一条有效档案（服务端唯一约束），新增前应先查询是否已存在。
 */
export interface ProjectRdProfile extends BaseEntity {
  id?: string
  projectId?: string
  /** 客户需求编号 */
  customerRequestNo?: string
  /** 客户产品型号 */
  customerProductModel?: string
  /** 内部目标型号 */
  targetProductModel?: string
  /** 目标样品数量 */
  targetSampleQty?: number
  /** 目标样品日期（yyyy-MM-dd） */
  targetSampleDate?: string
  /** 目标量产日期（yyyy-MM-dd） */
  targetMassDate?: string
  /** 目标单价（非实际成本） */
  targetUnitPrice?: number
  /** 目标币种 */
  targetCurrency?: string
  /** 产品规格摘要 */
  productSpecSummary?: string
  /** 技术要求 */
  technicalRequirement?: string
  /** 测试要求 */
  testRequirement?: string
  /** 认证要求 */
  certificationRequirement?: string
  /** 研发负责人用户ID，可跨部门 */
  rdLeaderUserId?: string
  /** 客户确认状态（服务端默认 PENDING；无独立字典，展示复用 erp_pm_customer_feedback_status） */
  customerApprovalStatus?: string
  /** 更新者姓名 */
  updateByName?: string
  /** 乐观锁版本号（编辑必传） */
  version?: number
}

/** 研发档案分页查询参数（服务端仅消费以下字段） */
export interface ProjectRdQuery extends PageDomain {
  projectId?: string
  /** 客户需求编号（模糊） */
  customerRequestNo?: string
  /** 内部目标型号（模糊） */
  targetProductModel?: string
}

/** 研发档案新增/编辑表单 */
export interface ProjectRdProfileForm {
  /** 编辑时必填 */
  id?: string
  /** 编辑时必填（乐观锁） */
  version?: number
  /** 新增时必填 */
  projectId?: string
  customerRequestNo?: string
  customerProductModel?: string
  targetProductModel?: string
  targetSampleQty?: number
  targetSampleDate?: string
  targetMassDate?: string
  targetUnitPrice?: number
  targetCurrency?: string
  productSpecSummary?: string
  technicalRequirement?: string
  testRequirement?: string
  certificationRequirement?: string
  rdLeaderUserId?: string
  /** 客户确认状态，空则服务端取 PENDING */
  customerApprovalStatus?: string
  remark?: string
}

/** 项目生效BOM关联（表 pm_project_bom_link，一个项目仅一条有效关联） */
export interface ProjectBomLink extends BaseEntity {
  id?: string
  projectId?: string
  /** 唯一BOM主档ID */
  bomId?: string
  /** 当前使用BOM版本ID */
  bomVersionId?: string
  /** 关联状态：字典 erp_pm_bom_relation_status */
  relationStatus?: string
  /** 关联时间 */
  linkedAt?: string
  /** 关联人用户ID */
  linkedBy?: string
}

/** 项目BOM版本履历（表 pm_project_bom_history，替换/解除关联时服务端写入） */
export interface ProjectBomHistory {
  id?: string
  projectId?: string
  bomId?: string
  /** 变更前版本 */
  fromBomVersionId?: string
  /** 变更后版本 */
  toBomVersionId?: string
  /** 关联项目变更单号 */
  changeNo?: string
  /** 版本变更原因 */
  changeReason?: string
  /** 变更人用户ID */
  changedBy?: string
  /** 变更时间 */
  changedAt?: string
  /** 链路追踪ID */
  traceId?: string
}

/**
 * BOM 关联/替换表单
 *
 * 首次关联只需 projectId + bomId + bomVersionId；
 * 已存在生效关联时再次提交视为替换，changeReason 必填且服务端写履历。
 */
export interface ProjectBomLinkForm {
  projectId?: string
  bomId?: string
  bomVersionId?: string
  /** 关联项目变更单号，可空 */
  changeNo?: string
  /** 替换已有生效关联时必填 */
  changeReason?: string
  remark?: string
}

/** 研发概览：研发档案 + 生效BOM关联 + BOM变更履历（按变更时间倒序） */
export interface ProjectRdDetail {
  profile?: ProjectRdProfile
  bomLink?: ProjectBomLink
  bomHistories?: ProjectBomHistory[]
}
