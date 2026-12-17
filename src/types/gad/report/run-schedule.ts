import type { TagType } from '@/utils/gad/common/display'

/** GAD-11 报表定时运行计划（gad_report_schedule）类型契约，基路径 `/gad/report/schedule`。 */

export type ReportScheduleType =
  | 'DAILY'
  | 'WEEKLY'
  | 'MONTHLY'
  | 'QUARTERLY'
  | 'YEARLY'
  | 'CRON'
export type ReportScheduleStatus = 'ACTIVE' | 'PAUSED' | 'INACTIVE'

export interface ReportScheduleQuery {
  companyId: string
  pageNum: number
  pageSize: number
  reportId?: string
  scheduleType?: string
  scheduleStatus?: string
  keyword?: string
}

export interface ReportScheduleUpsertPayload {
  companyId: string
  scheduleCode: string
  scheduleName: string
  reportId: string
  scheduleType: ReportScheduleType
  scheduleExpression?: string | null
  timezoneCode?: string | null
  parameterConfig?: string | null
  exportFormat?: string | null
  nextRunAt?: string | null
  reason?: string | null
}

export interface ReportScheduleStatusPayload {
  status: ReportScheduleStatus
  reason?: string | null
}

export interface ReportScheduleVO {
  id: string
  companyId: string | null
  scheduleCode: string | null
  scheduleName: string | null
  reportId: string | null
  scheduleType: string | null
  scheduleExpression: string | null
  timezoneCode: string | null
  parameterConfig: string | null
  exportFormat: string | null
  scheduleStatus: string | null
  nextRunAt: string | null
  lastRunAt: string | null
  createdBy: string | null
  createdAt: string | null
  updatedAt: string | null
}

export const REPORT_SCHEDULE_TYPE_LABELS: Record<ReportScheduleType, string> = {
  DAILY: '每日',
  WEEKLY: '每周',
  MONTHLY: '每月',
  QUARTERLY: '每季度',
  YEARLY: '每年',
  CRON: 'Cron 表达式'
}

export const REPORT_SCHEDULE_TYPE_OPTIONS: Array<{
  value: ReportScheduleType
  label: string
}> = [
  { value: 'DAILY', label: '每日' },
  { value: 'WEEKLY', label: '每周' },
  { value: 'MONTHLY', label: '每月' },
  { value: 'QUARTERLY', label: '每季度' },
  { value: 'YEARLY', label: '每年' },
  { value: 'CRON', label: 'Cron 表达式' }
]

export const REPORT_SCHEDULE_STATUS_LABELS: Record<ReportScheduleStatus, string> = {
  ACTIVE: '启用',
  PAUSED: '暂停',
  INACTIVE: '停用'
}

export const REPORT_SCHEDULE_STATUS_OPTIONS: Array<{
  value: ReportScheduleStatus
  label: string
}> = [
  { value: 'ACTIVE', label: '启用' },
  { value: 'PAUSED', label: '暂停' },
  { value: 'INACTIVE', label: '停用' }
]

export const REPORT_SCHEDULE_TIMEZONE_DEFAULT = 'Asia/Shanghai'

export function scheduleTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return REPORT_SCHEDULE_TYPE_LABELS[value as ReportScheduleType] ?? value
}

export function scheduleStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return REPORT_SCHEDULE_STATUS_LABELS[value as ReportScheduleStatus] ?? value
}

export function scheduleStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'PAUSED') return 'warning'
  return 'info'
}

/** 定时计划状态机：ACTIVE↔PAUSED，ACTIVE/PAUSED→INACTIVE，INACTIVE→ACTIVE。 */
export function allowedScheduleTargets(current?: string | null): ReportScheduleStatus[] {
  if (current === 'ACTIVE') return ['PAUSED', 'INACTIVE']
  if (current === 'PAUSED') return ['ACTIVE', 'INACTIVE']
  if (current === 'INACTIVE') return ['ACTIVE']
  return []
}
