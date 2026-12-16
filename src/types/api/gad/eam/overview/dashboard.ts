import type { RepairRecord } from '../maintenance/repair'
import type { MaintenanceTask } from '../maintenance/maintenance'

/** 故障趋势点（按月） */
export interface TrendPoint {
  /** 月份（yyyy-MM） */
  month: string
  /** 当月故障次数 */
  faultCount: number
  /** 当月健康率（预留，本期恒为 null，前端不渲染该折线） */
  healthyRate?: number | null
}

/** 车间维度统计行 */
export interface WorkshopStat {
  workshop: string
  equipCount: number
  faultCount: number
  downtimeMinutes: number
  repairingCount: number
}

/** 设备工作台汇总 */
export interface DashboardSummary {
  total: number
  running: number
  standby: number
  repairing: number
  maintenance: number
  scrapped: number
  /** 健康率（%） */
  healthyRate: number
  /** MTBF（小时） */
  mtbfHours: number
  /** MTTR（分钟） */
  mttrMinutes: number
  /** 校准预警数（临期 + 过期） */
  calibrationWarning: number
  /** 逾期保养任务数（真实总数） */
  overdueMaintenance: number
  /** 近 6 月故障趋势（服务端补齐连续月份） */
  trend: TrendPoint[]
  workshopStats: WorkshopStat[]
  /** 待处理维修单（PENDING/REPAIRING，最多 10 条） */
  pendingRepairs: RepairRecord[]
  /** 逾期保养任务（最多 10 条；工作台列表不返回 overdue 标志，列表本身即已达期未完工） */
  overdueTasks: MaintenanceTask[]
}
