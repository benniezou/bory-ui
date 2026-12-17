import type { BaseEntity, PageDomain } from '../common'

/**
 * 执行快照行（表 pmc_monitor_snapshot 实体直出，全厂行 siteId='0'）
 *
 * - taskOrdered=已建工单、taskReleased=已下达，「待下达」由前端按 taskOrdered−taskReleased 现算
 * - planQty/completedQty 为 BigDecimal，序列化为 number
 */
export interface PmcMonitorSnapshot {
  id?: string
  /** 快照日期（yyyy-MM-dd） */
  snapshotDate?: string
  /** 车间/产线地点ID（'0'=全厂汇总） */
  siteId?: string
  /** 车间/产线名称快照 */
  siteName?: string
  /** 排程任务总数 */
  taskTotal?: number
  /** 已建工单任务数 */
  taskOrdered?: number
  /** 已下达任务数 */
  taskReleased?: number
  /** 已完工任务数 */
  taskCompleted?: number
  /** 延期任务数 */
  taskDelayed?: number
  /** 缺料工单数 */
  orderShortage?: number
  /** 计划数量合计 */
  planQty?: number
  /** 已完工数量合计 */
  completedQty?: number
}

/** OPEN 预警按 (类型, 严重度) 计数行 */
export interface PmcMonitorAlertStat {
  /** 预警类型：字典 erp_pmc_alert_type */
  alertType?: string
  /** 严重程度：字典 erp_pmc_alert_severity */
  severity?: string
  alertCount?: number
}

/** 排程任务状态漏斗行 */
export interface PmcMonitorFunnelStat {
  /** 任务状态：字典 erp_pmc_schedule_task_status */
  taskStatus?: string
  taskCount?: number
}

/**
 * 态势总览（PmcMonitorOverviewVO）
 *
 * - 从未生成过快照时 snapshotDate/factory/siteSnapshots 为空，前端整体走空态
 * - mrpPlanNo/mrpShortageMaterialCount 无启用计划或无成功批次时为 null
 */
export interface PmcMonitorOverview {
  snapshotDate?: string
  factory?: PmcMonitorSnapshot
  siteSnapshots?: PmcMonitorSnapshot[]
  alertStats?: PmcMonitorAlertStat[]
  openAlertTotal?: number
  taskFunnel?: PmcMonitorFunnelStat[]
  mrpPlanNo?: string
  mrpShortageMaterialCount?: number
}

/** 按日趋势点（PmcMonitorTrendVO，无快照/无新增日期由服务层补零，序列连续） */
export interface PmcMonitorTrend {
  /** 统计日期（yyyy-MM-dd） */
  snapshotDate?: string
  taskCompleted?: number
  taskDelayed?: number
  planQty?: number
  completedQty?: number
  alertNewCount?: number
}

/**
 * 异常预警（表 pmc_monitor_alert 的查询视图 PmcMonitorAlertVO）
 *
 * - 审计时间字段名沿用后端 JSON 约定 gmtCreate/gmtModified（列 create_time/update_time 的别名）
 */
export interface PmcMonitorAlert extends BaseEntity {
  id?: string
  /** 预警单号（ALT-YYYYMM-XXXXX） */
  alertNo?: string
  /** 预警类型：字典 erp_pmc_alert_type */
  alertType?: string
  /** 严重程度：字典 erp_pmc_alert_severity */
  severity?: string
  /** 关联对象类型：SCHEDULE_TASK/PRODUCTION_ORDER/MPS_LINE */
  bizType?: string
  /** 关联对象ID */
  bizId?: string
  /** 关联对象单号快照 */
  bizNo?: string
  materialId?: string
  materialCode?: string
  materialName?: string
  alertTitle?: string
  alertContent?: string
  /** 预警状态：字典 erp_pmc_alert_status（OPEN/ACKED/CLOSED） */
  alertStatus?: string
  ackBy?: string
  ackTime?: string
  closeBy?: string
  closeTime?: string
  /** 处理说明 */
  handleRemark?: string
  createBy?: string
  /** 创建时间（yyyy-MM-dd HH:mm:ss） */
  gmtCreate?: string
  updateBy?: string
  gmtModified?: string
}

/** 预警分页查询参数 */
export interface PmcMonitorAlertQuery extends PageDomain {
  /** 预警类型（精确） */
  alertType?: string
  /** 严重程度（精确） */
  severity?: string
  /** 预警状态（精确） */
  alertStatus?: string
  /** 关联单号（模糊） */
  bizNo?: string
  /** 标题/内容关键字（模糊） */
  keyword?: string
}
