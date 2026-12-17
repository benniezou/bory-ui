/**
 * GAD-07 员工餐厅：营业日统计快照类型契约（菜单 gad/canteen/finance/daily-statistics）。
 */

export interface CanteenDailyStatisticsQuery {
  pageNum: number
  pageSize: number
  companyId?: string | number
  canteenId?: string | number
  statisticsDate?: string
  mealPeriodId?: string | number
}

export interface CanteenDailyStatisticsVO {
  id: string
  companyId: string
  canteenId: string
  statisticsDate: string
  mealPeriodId: string | null
  eligibleCount: number | null
  actualDinerCount: number | null
  mealQuantity: string
  grossAmount: string
  subsidyAmount: string
  payableAmount: string
  currencyCode: string
  generatedAt: string
  createdAt: string
}

export interface CanteenDailyStatisticsGeneratePayload {
  companyId: string | number
  canteenId?: string | number | null
  statisticsDate?: string | null
  mealPeriodId?: string | number | null
  reason?: string | null
}

export interface CanteenDailyStatisticsDimensionQuery {
  companyId: string | number
  canteenId: string | number
  statisticsDate: string
  mealPeriodId?: string | number | null
}
