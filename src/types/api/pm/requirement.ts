import type { BaseEntity, PageDomain } from '../common'

/**
 * 项目需求（表 pm_project_requirement）
 *
 * 一条需求编号对应多行版本记录（versionNo 递增），同一时刻仅最新版本可编辑/修订；
 * 发生修订时旧版本由服务端置为 CLOSED，历史版本只读。
 */
export interface ProjectRequirement extends BaseEntity {
  id?: string
  projectId?: string
  /** 需求编号（服务端编码中心发号，修订沿用同一编号） */
  requirementNo?: string
  /** 需求类型：字典 erp_pm_requirement_type（空则服务端取 FUNCTIONAL） */
  requirementType?: string
  requirementName?: string
  requirementDesc?: string
  /** 目标值/规格 */
  targetValue?: string
  acceptanceCriteria?: string
  /** 优先级：字典 erp_pm_priority（空则服务端取 NORMAL） */
  priority?: string
  /** 需求来源：字典 erp_pm_requirement_source */
  sourceType?: string
  /** 需求版本号，从 1 开始 */
  versionNo?: number
  /** 需求状态：字典 erp_pm_requirement_status（仅创建/修订时由服务端写入） */
  status?: string
  /** 确认人用户ID */
  confirmedBy?: string
  /** 确认时间 */
  confirmedAt?: string
  /** 版本变更原因（修订生成的新版本才有） */
  changeReason?: string
  /** 更新者姓名 */
  updateByName?: string
  /** 乐观锁版本号（编辑/修订必传） */
  version?: number
}

/** 需求分页查询参数（服务端仅消费以下字段） */
export interface ProjectRequirementQuery extends PageDomain {
  projectId?: string
  status?: string
  requirementType?: string
  sourceType?: string
  /** 需求编号（模糊） */
  requirementNo?: string
  /** 需求名称（模糊） */
  requirementName?: string
}

/** 需求新增/编辑表单 */
export interface ProjectRequirementForm {
  /** 编辑时必填 */
  id?: string
  /** 编辑时必填（乐观锁） */
  version?: number
  /** 新增时必填 */
  projectId?: string
  requirementType?: string
  requirementName?: string
  requirementDesc?: string
  targetValue?: string
  acceptanceCriteria?: string
  priority?: string
  sourceType?: string
  remark?: string
}

/**
 * 需求修订表单
 *
 * 服务端新建同 requirementNo 的下一版本（旧版本置 CLOSED），
 * 未传字段沿用旧版本值，changeReason 必填。
 */
export interface ProjectRequirementReviseForm {
  /** 当前版本乐观锁版本号，必填 */
  version?: number
  /** 版本变更原因，必填 */
  changeReason?: string
  requirementType?: string
  requirementName?: string
  requirementDesc?: string
  targetValue?: string
  acceptanceCriteria?: string
  priority?: string
  sourceType?: string
  remark?: string
}

/** 需求详情：当前版本 + 同需求编号的全部版本（按版本号倒序） */
export interface ProjectRequirementDetail {
  requirement?: ProjectRequirement
  versions?: ProjectRequirement[]
}
