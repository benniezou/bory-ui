/**
 * GAD-05 访客管理 - 访客统计类型（对齐后端 `/gad/visitor/stats/overview` 合同）。
 *
 * 口径：全部计数字段为 string，前端展示直接使用（不做数值换算）；
 * appointmentStatusCounts / visitorCategoryCounts 为「编码 → 数量字符串」映射。
 */

export type Id = string

/** KPI 计数字段名 */
export type VisitorStatsCountKey =
  | 'totalVisitors'
  | 'appointmentCount'
  | 'checkinCount'
  | 'onSiteCount'
  | 'pendingReviewCount'
  | 'overdueCount'
  | 'activeRestrictionCount'
  | 'openExceptionCount'
  | 'activePassCount'

/** 与后端 `VisitorStatsVO` 字段一一对应 */
export interface VisitorStatsVO {
  totalVisitors?: string
  appointmentCount?: string
  checkinCount?: string
  onSiteCount?: string
  pendingReviewCount?: string
  overdueCount?: string
  activeRestrictionCount?: string
  openExceptionCount?: string
  activePassCount?: string
  appointmentStatusCounts?: Record<string, string>
  visitorCategoryCounts?: Record<string, string>
  dateFrom?: string
  dateTo?: string
}

export interface VisitorStatsQueryParams {
  companyId: Id
  /** yyyy-MM-dd，可选（缺省后端默认近 30 天） */
  dateFrom?: string
  /** yyyy-MM-dd，可选 */
  dateTo?: string
}

// ---------------------------------------------------------------- 展示口径

export const APPOINTMENT_STATUS_LABELS: Record<string, string> = {
  DRAFT: '草稿',
  SUBMITTED: '待审核',
  CONFIRMED: '已确认',
  REJECTED: '已驳回',
  CANCELLED: '已取消',
  ARRIVED: '已到访',
  COMPLETED: '已完成',
  NO_SHOW: '未到访'
}

export const VISITOR_CATEGORY_LABELS: Record<string, string> = {
  CUSTOMER: '客户',
  SUPPLIER: '供应商',
  PARTNER: '合作伙伴',
  GOVERNMENT: '政府机构',
  OTHER: '其他'
}
