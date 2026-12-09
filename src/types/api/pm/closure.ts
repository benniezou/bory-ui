import type { BaseEntity, PageDomain } from '../common'

/** 项目结项记录（表 pm_project_closure） */
export interface PmClosureRecord extends BaseEntity {
  id?: string
  projectId?: string
  closureNo?: string
  /** 字典 erp_pm_closure_status */
  closureStatus?: string
  /** 检查项快照 JSON */
  checklistSnapshot?: string
  deliverableComplete?: number
  unresolvedIssueCount?: number
  unconfirmedCostCount?: number
  budgetReconciled?: number
  bomConsistent?: number
  summary?: string
  lessonsLearned?: string
  residualRisk?: string
  requestedBy?: string
  requestedAt?: string
  closedBy?: string
  closedAt?: string
  updateByName?: string
  version?: number
}

/** 结项检查单项 */
export interface PmClosureCheckItem {
  code?: string
  label?: string
  /** PASS/FAIL */
  result?: string
  detail?: string
}

/** 结项检查结果（实时计算） */
export interface PmClosureCheck {
  projectId?: string
  passed?: boolean
  items?: PmClosureCheckItem[]
  unresolvedIssueCount?: number
  unconfirmedCostCount?: number
}

/** 结项提交表单 */
export interface PmClosureSaveForm {
  summary?: string
  lessonsLearned?: string
  residualRisk?: string
}

/** 结项记录分页查询参数 */
export interface PmClosureQuery extends PageDomain {
  projectId?: string
  closureStatus?: string
}
