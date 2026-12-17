import type { BaseEntity } from '../common'

/**
 * PMC 工作日历行（后端 PmcScheduleCalendar / PmcCalendarVO）
 *
 * - 一行 = 某车间某日某班次的标准产能；capacityQty=0 或 dayType 非 WORK 表示该班不排产
 * - 雪花 id 后端序列化为字符串；未维护的日期后端按「标准工作日」兜底
 * - dayType：字典 erp_pmc_calendar_day_type（WORK/REST/HOLIDAY）；shiftCode：字典 erp_pmc_shift_code（DAY/MID/NIGHT）
 */
export interface PmcWorkCalendar extends BaseEntity {
  id?: string
  /** 车间/产线地点ID（site.id，primary_usage=PRODUCTION） */
  siteId?: string
  siteCode?: string
  siteName?: string
  /** 日历日期（yyyy-MM-dd） */
  calendarDate?: string
  /** 班次编码 */
  shiftCode?: string
  /** 日期类型 */
  dayType?: string
  /** 本班次标准产能（0=不排产） */
  capacityQty?: number
  delFlag?: string
}

/** 车间下拉项（GET /pmc/calendar/workshops，WorkshopOption） */
export interface WorkshopOption {
  siteId?: string
  siteCode?: string
  siteName?: string
  /** 站点主要用途（字典 erp_site_usage） */
  primaryUsage?: string
}

/** 日历区间查询参数（GET /pmc/calendar/list，区间必填且跨度 ≤ 366 天；siteId 空=全部车间） */
export interface CalendarListQuery {
  siteId?: string
  /** yyyy-MM-dd */
  startDate: string
  /** yyyy-MM-dd */
  endDate: string
}

/** 批量铺日历入参（POST /pmc/calendar/batch，按 uk(site_id, calendar_date, shift_code) upsert） */
export interface CalendarBatchRequest {
  siteIds: string[]
  startDate: string
  endDate: string
  /** WORK/REST/HOLIDAY，缺省 WORK */
  dayType?: string
  /** 班次编码，缺省 DAY */
  shiftCode?: string
  /** 标准产能（>=0，0=不排产），缺省 0 */
  capacityQty?: number
  remark?: string
}
