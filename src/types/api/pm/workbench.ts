import type { PmMilestone } from './project'
import type { PmTask } from './task'

/** 工作台状态分组计数 */
export interface PmStatusCount {
  code?: string
  count?: number
}

/** 项目工作台统计（/pm/workbench/stats） */
export interface PmWorkbenchStats {
  /** 进行中项目数 */
  activeProjectCount?: number
  /** 我的项目数（负责人或有效成员） */
  myProjectCount?: number
  projectStatusCounts?: PmStatusCount[]
  taskStatusCounts?: PmStatusCount[]
  myTodoTaskCount?: number
  myTodoTasks?: PmTask[]
  openIssueCount?: number
  severeOpenIssueCount?: number
  pendingCostCount?: number
  upcomingMilestones?: PmMilestone[]
  /** 本月已确认工时合计 */
  myMonthWorklogHours?: number
}
