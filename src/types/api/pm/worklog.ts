import type { BaseEntity, PageDomain } from '../common'

/** 项目工时（表 pm_project_worklog） */
export interface ProjectWorklog extends BaseEntity {
  id?: string
  projectId?: string
  taskId?: string
  userId?: string
  workDate?: string
  workHours?: number
  workContent?: string
  /** 字典 erp_pm_worklog_type */
  workType?: string
  /** 字典 erp_pm_worklog_status */
  recordStatus?: string
  confirmedBy?: string
  confirmedAt?: string
  /** 字典 erp_pm_worklog_source */
  sourceType?: string
  updateByName?: string
  version?: number
}

/** 工时分页查询参数 */
export interface ProjectWorklogQuery extends PageDomain {
  projectId?: string
  taskId?: string
  userId?: string
  recordStatus?: string
  beginDate?: string
  endDate?: string
}
