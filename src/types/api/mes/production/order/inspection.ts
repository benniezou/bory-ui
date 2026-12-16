import type { BaseEntity, PageDomain } from '../../../common'

/**
 * 生产巡检计划（表 prod_insp_plan）
 *
 * - 计划定义「对什么对象、按什么时间规则、用哪套检验标准」周期巡检
 * - 时间规则三选一：INTERVAL（intervalValue+intervalUnit）、FIXED_TIME（fixedTimes JSON 数组）、
 *   SHIFT（shiftCodes JSON 数组）
 * - planCode 编码中心发号；target/material/prodOrder 快照由服务端按主档回填
 */
export interface ProdInspPlan extends BaseEntity {
  id?: string
  /** 计划编号（INSP-PLAN-yyyyMMdd-xxxx） */
  planCode?: string
  planName?: string
  /** 计划类型：字典 prod_insp_plan_type（V1 固定 PRODUCT） */
  planType?: string
  /** 巡检对象类型：字典 prod_insp_target_type（PROD_ORDER/MATERIAL） */
  targetType?: string
  targetId?: string
  targetCode?: string
  targetName?: string
  materialId?: string
  materialCode?: string
  materialName?: string
  prodOrderId?: string
  prodOrderNo?: string
  processId?: string
  processName?: string
  /** 检验标准ID（quality_baseline.id） */
  baselineId?: string
  /** 检验标准名称快照 */
  baselineName?: string
  /** 时间规则：字典 prod_insp_rule_type（INTERVAL/FIXED_TIME/SHIFT） */
  ruleType?: string
  /** 固定间隔数值 */
  intervalValue?: number
  /** 间隔单位：字典 prod_insp_interval_unit（MINUTE/HOUR/DAY） */
  intervalUnit?: string
  /** 每日固定时间点 JSON 数组，如 ["08:30","16:30"] */
  fixedTimes?: string
  /** 班次编码 JSON 数组，如 ["EARLY","NIGHT"] */
  shiftCodes?: string
  /** 执行条件（V1 固定 CALENDAR） */
  execCondition?: string
  /** 首次执行基准时间 */
  firstExecTime?: string
  effectiveStart?: string
  effectiveEnd?: string
  /** 允许延迟分钟数（超过标逾期） */
  allowDelayMinutes?: number
  /** 分配方式：字典 prod_insp_assign_mode（USER/ROLE） */
  assignMode?: string
  ownerId?: string
  ownerName?: string
  /** 逾期策略：字典 prod_insp_overdue_policy */
  overduePolicy?: string
  /** 计划状态：字典 prod_insp_plan_status（DRAFT/ENABLED/DISABLED） */
  planStatus?: string
  lastScheduledAt?: string
  nextScheduledAt?: string
  delFlag?: string
}

/** 计划保存入参（新增/修改同构） */
export type ProdInspPlanSaveDTO = Omit<
  ProdInspPlan,
  'planCode' | 'lastScheduledAt' | 'nextScheduledAt' | 'delFlag' | 'gmtCreate' | 'gmtModified' | 'createBy' | 'updateBy'
>

/** 计划变更历史（表 prod_insp_plan_history） */
export interface ProdInspPlanHistory extends BaseEntity {
  id?: string
  planId?: string
  versionNo?: number
  /** 变更动作：CREATE/UPDATE/ENABLE/DISABLE */
  changeType?: string
  /** 变更后计划完整配置快照 JSON */
  snapshotJson?: string
  operatorBy?: string
}

/** 巡检任务（表 prod_insp_task） */
export interface ProdInspTask extends BaseEntity {
  id?: string
  taskNo?: string
  scheduleUniqueKey?: string
  planId?: string
  planCode?: string
  planName?: string
  planSnapshotJson?: string
  taskType?: string
  materialId?: string
  materialCode?: string
  materialName?: string
  prodOrderId?: string
  prodOrderNo?: string
  processId?: string
  processName?: string
  baselineId?: string
  scheduledAt?: string
  deadlineAt?: string
  /** 是否逾期：0 正常 / 1 已逾期 */
  isOverdue?: string
  inspectorId?: string
  inspectorName?: string
  /** 任务状态：字典 prod_insp_task_status（PENDING/IN_PROGRESS/COMPLETED/CANCELLED） */
  taskStatus?: string
  startedAt?: string
  completedAt?: string
  /** 业务结论：字典 prod_insp_biz_result（NONE/PASS/FAIL） */
  bizResult?: string
  qcInspId?: string
  qcInspNo?: string
  /** 不合格联动生成的 NCR 单ID/单号 */
  qcNcrId?: string
  qcNcrNo?: string
  execRemark?: string
  delFlag?: string
}

/** 巡检任务实测明细（表 prod_insp_task_item） */
export interface ProdInspTaskItem extends BaseEntity {
  id?: string
  taskId?: string
  baselineItemId?: string
  itemCode?: string
  itemName?: string
  /** 值类型：字典 prod_insp_value_type（NUMERIC/BOOLEAN/TEXT） */
  valueType?: string
  standardVal?: number
  upperLimit?: number
  lowerLimit?: number
  unit?: string
  inspectionMethod?: string
  /** 是否必检项：1 是 / 0 否 */
  isMandatory?: string
  measuredVal?: number
  /** 定性结果：字典 prod_insp_qualitative_val（NORMAL/ABNORMAL/NA） */
  qualitativeVal?: string
  /** 单项判定：字典 prod_insp_item_result（UNCHECKED/PASS/FAIL） */
  itemResult?: string
  defectDesc?: string
  attachmentUrls?: string
  sortOrder?: number
}

/** 任务详情出参 */
export interface ProdInspTaskDetailVO {
  task?: ProdInspTask
  baselineName?: string
  items?: ProdInspTaskItem[]
}

/** 明细提交行 */
export interface ProdInspTaskItemSubmitDTO {
  taskItemId?: string
  measuredVal?: number
  qualitativeVal?: string
  defectDesc?: string
  attachmentUrls?: string
  remark?: string
}

/** 任务提交/暂存入参 */
export interface ProdInspTaskSubmitDTO {
  items?: ProdInspTaskItemSubmitDTO[]
  execRemark?: string
  /** NCR 缺陷等级（CR/MAJOR/MINOR，空则 MAJOR） */
  defectLevel?: string
  /** NCR 不合格现象描述（空则自动汇总不合格项） */
  defectSummary?: string
}

/** 计划列表查询参数 */
export interface ProdInspPlanQueryParams extends PageDomain {
  planCode?: string
  planName?: string
  targetCode?: string
  targetName?: string
  planType?: string
  targetType?: string
  ruleType?: string
  planStatus?: string
  ownerId?: string
}

/** 任务列表查询参数 */
export interface ProdInspTaskQueryParams extends PageDomain {
  taskNo?: string
  planCode?: string
  planName?: string
  materialCode?: string
  materialName?: string
  prodOrderNo?: string
  planId?: string
  inspectorId?: string
  taskStatus?: string
  bizResult?: string
  isOverdue?: string
  /** 计划执行时间范围（yyyy-MM-dd HH:mm:ss） */
  plannedFrom?: string
  plannedTo?: string
}

/** 任务中心顶部统计 */
export interface ProdInspTaskStats {
  pendingCount?: number
  inProgressCount?: number
  completedCount?: number
  cancelledCount?: number
  overdueCount?: number
  todayCompletedCount?: number
}
