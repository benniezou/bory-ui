import type { BaseEntity } from '../../../common'

/** 保养任务查询 */
export interface MaintenanceQuery {
  pageNum?: number
  pageSize?: number
  taskNo?: string
  equipId?: string
  equipCode?: string
  equipName?: string
  level?: string
  status?: string
  /** 计划日期区间（yyyy-MM-dd） */
  beginPlanDate?: string
  endPlanDate?: string
}

/** 保养任务（表 md_equipment_maintenance_task） */
export interface MaintenanceTask extends BaseEntity {
  id?: string
  companyId?: string
  factoryId?: string
  plantCode?: string
  taskNo?: string
  equipId?: string
  equipCode?: string
  equipName?: string
  /** 保养级别：LEVEL_1/LEVEL_2/OVERHAUL */
  level?: string
  planDate?: string
  actualFinishTime?: string
  executor?: string
  /** 状态：SCHEDULED/EXECUTING/COMPLETED */
  status?: string
  workHours?: number
  checklistSummary?: string
  updateByName?: string
  version?: number
  /** 是否逾期（服务端计算，瞬态） */
  overdue?: boolean
  /** 查询用计划日期区间（瞬态） */
  beginPlanDate?: string
  endPlanDate?: string
}

/** 完工表单 */
export interface MaintenanceCompleteForm {
  actualFinishTime?: string
  workHours?: number
  remark?: string
}
