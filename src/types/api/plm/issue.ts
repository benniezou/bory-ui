import type { BaseEntity, PageDomain } from '../common'

/** 项目问题（表 pm_project_issue） */
export interface ProjectIssue extends BaseEntity {
  id?: string
  projectId?: string
  phaseId?: string
  taskId?: string
  /** 问题编号（创建时由编码中心发号） */
  issueNo?: string
  /** 字典 erp_pm_issue_type */
  issueType?: string
  /** 字典 erp_pm_issue_severity */
  severity?: string
  title?: string
  description?: string
  /** 影响范围（varchar 500） */
  impactScope?: string
  /** 临时措施 */
  temporaryAction?: string
  /** 根因分析 */
  rootCause?: string
  /** 解决方案 */
  solution?: string
  /** 责任人（可跨部门） */
  ownerUserId?: string
  /** 计划解决日期（LocalDate） */
  planResolveDate?: string
  /** 实际解决日期（LocalDate，RESOLVED 时由服务端写入） */
  actualResolveDate?: string
  /** 字典 erp_pm_issue_status */
  status?: string
  /** 关闭人（CLOSED 时由服务端写入） */
  closedBy?: string
  updateByName?: string
  version?: number
}

/** 问题分页查询参数（服务端仅消费以下字段） */
export interface ProjectIssueQuery extends PageDomain {
  projectId?: string
  phaseId?: string
  taskId?: string
  ownerUserId?: string
  status?: string
  issueType?: string
  severity?: string
  /** 问题编号，模糊匹配 */
  issueNo?: string
  /** 问题标题，模糊匹配 */
  title?: string
}

/** 问题新增/修改表单（新增必填：projectId/title/description/ownerUserId） */
export interface ProjectIssueForm {
  id?: string
  /** 编辑时必填（乐观锁） */
  version?: number
  projectId?: string
  phaseId?: string
  taskId?: string
  issueType?: string
  severity?: string
  title?: string
  description?: string
  impactScope?: string
  temporaryAction?: string
  rootCause?: string
  solution?: string
  ownerUserId?: string
  /** yyyy-MM-dd */
  planResolveDate?: string
  remark?: string
}

/** 问题状态流转表单（目标状态必须在 OPEN/IN_PROGRESS/RESOLVED/CLOSED/CANCELLED 内且满足状态机） */
export interface ProjectIssueStatusForm {
  status: string
  remark?: string
}
