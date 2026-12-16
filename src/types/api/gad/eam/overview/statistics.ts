/** 统计页查询（缺省近 12 个月） */
export interface StatisticsQuery {
  /** yyyy-MM-dd */
  beginDate?: string
  /** yyyy-MM-dd */
  endDate?: string
}

/** 名称/数值分布行（故障类型、校准状态） */
export interface DistributionItem {
  name: string
  value: number
}

/** 车间维度统计行 */
export interface StatisticsWorkshopItem {
  workshop: string
  equipCount: number
  faultCount: number
  downtimeMinutes: number
  repairingCount: number
}

/** 保养完成率（按月） */
export interface MaintenanceCompletionItem {
  /** 月份（yyyy-MM） */
  month: string
  total: number
  completed: number
}

/** 设备统计页汇总 */
export interface StatisticsSummary {
  /** MTBF（小时） */
  mtbfHours: number
  /** MTTR（分钟） */
  mttrMinutes: number
  /** 健康率（%，与工作台同口径） */
  healthyRate: number
  /** 区间内故障总次数（全部维修单，按报修时间） */
  totalFaults: number
  /** 区间内已完结维修单数（MTTR/MTBF 分母） */
  completedFaults: number
  /** 停机总分钟 */
  totalDowntimeMinutes: number
  faultTypeDistribution: DistributionItem[]
  workshopStats: StatisticsWorkshopItem[]
  maintenanceCompletion: MaintenanceCompletionItem[]
  calibrationDistribution: DistributionItem[]
}
