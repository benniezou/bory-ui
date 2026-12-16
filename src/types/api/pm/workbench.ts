import type { ProjectMilestone } from './project'
import type { ProjectTask } from './task'

/** 工作台状态分组计数 */
export interface ProjectStatusCount {
  code?: string
  count?: number
}

/** 项目工作台统计（/pm/workbench/stats） */
export interface ProjectWorkbenchStats {
  /** 进行中项目数 */
  activeProjectCount?: number
  /** 我的项目数（负责人或有效成员） */
  myProjectCount?: number
  projectStatusCounts?: ProjectStatusCount[]
  taskStatusCounts?: ProjectStatusCount[]
  myTodoTaskCount?: number
  myTodoTasks?: ProjectTask[]
  openIssueCount?: number
  severeOpenIssueCount?: number
  pendingCostCount?: number
  upcomingMilestones?: ProjectMilestone[]
  /** 本月已确认工时合计 */
  myMonthWorklogHours?: number
}
