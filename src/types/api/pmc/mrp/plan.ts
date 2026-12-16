import type { BaseEntity, PageDomain } from '../../common'

/**
 * MRP 计划（表 mrp_plan）
 *
 * - 计划是运算的入口：ACTIVE 计划可「立即运算」，每次运算生成一条 mrp_plan_run 批次
 * - runningRunId 非空表示正在运算（并发闸门），latestRunId 指向最近一次成功批次
 * - planNo 由编码中心发号（MRP_PLAN），前端只读
 */
export interface MrpPlan extends BaseEntity {
  id?: string
  /** 计划号：编码中心发号（MPYYYYMM00001） */
  planNo?: string
  /** 计划名称 */
  planName?: string
  /** 计划类型：STANDARD（本期唯一取值） */
  planType?: string
  /** 展望期开始（可空） */
  horizonStart?: string
  /** 展望期结束（可空） */
  horizonEnd?: string
  /** 正在运算的批次ID，非空表示运算中 */
  runningRunId?: string
  /** 最近一次成功批次ID */
  latestRunId?: string
  /** 状态：字典 erp_mrp_plan_status（ACTIVE/INACTIVE） */
  status?: string
  delFlag?: string
  /** 是否正在运算（后端派生） */
  running?: boolean
  /** 最近成功批次号（后端回填） */
  latestRunNo?: string
  /** 最近成功批次状态（后端回填） */
  latestRunStatus?: string
  /** 最近成功批次开始时间（后端回填） */
  latestRunTime?: string
}

/**
 * MRP 运算批次（表 mrp_plan_run）
 *
 * - 状态机 RUNNING → SUCCESS | FAILED，同步执行，失败也留痕（errorMessage）
 * - moCount/materialCount/shortageMaterialCount/createdCount 为本次运算统计
 */
export interface MrpPlanRun extends BaseEntity {
  id?: string
  /** 所属计划ID */
  planId?: string
  /** 批次号：编码中心发号（MRYYYYMM00001） */
  runNo?: string
  /** 触发方式：字典 erp_mrp_run_type（MANUAL/SCHEDULED） */
  runType?: string
  /** 触发来源：MANUAL / MO_RELEASE / MO_VOID / MO_COMPLETE（工单联动重算） */
  triggerSource?: string
  /** 触发业务单号（工单号） */
  triggerBizNo?: string
  /** 受影响物料编码（逗号分隔，仅溯源） */
  affectedItems?: string
  /** 本次产出的生产建议数 */
  productionSuggestionCount?: number
  /** 运算模式：FULL（本期仅全量） */
  runMode?: string
  /** 状态：字典 erp_mrp_run_status（RUNNING/SUCCESS/FAILED） */
  status?: string
  /** 参与运算的工单数 */
  moCount?: number
  /** 参与运算的物料数 */
  materialCount?: number
  /** 存在缺口的物料数 */
  shortageMaterialCount?: number
  /** 本次新建/更新的建议数 */
  createdCount?: number
  /** 耗时(毫秒) */
  costMillis?: number
  /** 失败原因（FAILED 时写入） */
  errorMessage?: string
  /** 开始时间 */
  startTime?: string
  /** 结束时间 */
  finishTime?: string
  delFlag?: string
}

/** 计划分页查询参数 */
export interface MrpPlanQueryParams extends PageDomain {
  planNo?: string
  planName?: string
  status?: string
}

/** 批次分页查询参数 */
export interface MrpRunQueryParams extends PageDomain {
  planId?: string
  status?: string
}
