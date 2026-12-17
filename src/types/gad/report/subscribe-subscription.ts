import type { TagType } from '@/utils/gad/common/display'

/** GAD-11 报表订阅（gad_report_subscription）类型契约，基路径 `/gad/report/subscription`。 */

export type ReportSubscriptionScheduleType = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY'
export type ReportDeliveryChannel = 'IN_APP' | 'EMAIL' | 'OTHER'
export type ReportSubscriptionStatus = 'ACTIVE' | 'PAUSED' | 'CANCELLED'
export type ReportSubscriptionExportFormat = 'XLSX' | 'CSV' | 'PDF'

export interface ReportSubscriptionQuery {
  companyId: string
  pageNum: number
  pageSize: number
  reportId?: string
  scheduleType?: string
  subscriptionStatus?: string
  deliveryChannel?: string
  keyword?: string
}

export interface ReportSubscriptionUpsertPayload {
  companyId: string
  reportId: string
  subscriptionName?: string | null
  scheduleType: ReportSubscriptionScheduleType
  deliveryChannel: ReportDeliveryChannel
  exportFormat?: string | null
  parameterConfig?: string | null
  nextDeliveryAt?: string | null
  reason?: string | null
}

export interface ReportSubscriptionStatusPayload {
  status: ReportSubscriptionStatus
  reason?: string | null
}

export interface ReportSubscriptionVO {
  id: string
  companyId: string | null
  subscriptionNo: string | null
  reportId: string | null
  subscriberUserId: string | null
  subscriptionName: string | null
  scheduleType: string | null
  deliveryChannel: string | null
  exportFormat: string | null
  parameterConfig: string | null
  subscriptionStatus: string | null
  nextDeliveryAt: string | null
  lastDeliveryAt: string | null
  createdAt: string | null
  updatedAt: string | null
}

export const REPORT_SUBSCRIPTION_SCHEDULE_TYPE_LABELS: Record<
  ReportSubscriptionScheduleType,
  string
> = {
  DAILY: '每日',
  WEEKLY: '每周',
  MONTHLY: '每月',
  QUARTERLY: '每季度'
}

export const REPORT_SUBSCRIPTION_SCHEDULE_TYPE_OPTIONS: Array<{
  value: ReportSubscriptionScheduleType
  label: string
}> = [
  { value: 'DAILY', label: '每日' },
  { value: 'WEEKLY', label: '每周' },
  { value: 'MONTHLY', label: '每月' },
  { value: 'QUARTERLY', label: '每季度' }
]

export const REPORT_DELIVERY_CHANNEL_LABELS: Record<ReportDeliveryChannel, string> = {
  IN_APP: '站内信',
  EMAIL: '邮件',
  OTHER: '其他'
}

export const REPORT_DELIVERY_CHANNEL_OPTIONS: Array<{
  value: ReportDeliveryChannel
  label: string
}> = [
  { value: 'IN_APP', label: '站内信' },
  { value: 'EMAIL', label: '邮件' },
  { value: 'OTHER', label: '其他' }
]

export const REPORT_SUBSCRIPTION_EXPORT_FORMAT_OPTIONS: Array<{
  value: ReportSubscriptionExportFormat
  label: string
}> = [
  { value: 'XLSX', label: 'Excel(XLSX)' },
  { value: 'CSV', label: 'CSV' },
  { value: 'PDF', label: 'PDF' }
]

export const REPORT_SUBSCRIPTION_STATUS_LABELS: Record<ReportSubscriptionStatus, string> = {
  ACTIVE: '生效',
  PAUSED: '暂停',
  CANCELLED: '已取消'
}

export const REPORT_SUBSCRIPTION_STATUS_OPTIONS: Array<{
  value: ReportSubscriptionStatus
  label: string
}> = [
  { value: 'ACTIVE', label: '生效' },
  { value: 'PAUSED', label: '暂停' },
  { value: 'CANCELLED', label: '已取消' }
]

export function subscriptionScheduleTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return REPORT_SUBSCRIPTION_SCHEDULE_TYPE_LABELS[value as ReportSubscriptionScheduleType] ?? value
}

export function subscriptionChannelLabel(value?: string | null): string {
  if (!value) return '—'
  return REPORT_DELIVERY_CHANNEL_LABELS[value as ReportDeliveryChannel] ?? value
}

export function subscriptionExportFormatLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'XLSX') return 'Excel(XLSX)'
  if (value === 'CSV') return 'CSV'
  if (value === 'PDF') return 'PDF'
  return value
}

export function subscriptionStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return REPORT_SUBSCRIPTION_STATUS_LABELS[value as ReportSubscriptionStatus] ?? value
}

export function subscriptionStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'PAUSED') return 'warning'
  return 'info'
}

/** 订阅状态机：ACTIVE↔PAUSED，ACTIVE/PAUSED→CANCELLED，CANCELLED 终态。 */
export function allowedSubscriptionTargets(current?: string | null): ReportSubscriptionStatus[] {
  if (current === 'ACTIVE') return ['PAUSED', 'CANCELLED']
  if (current === 'PAUSED') return ['ACTIVE', 'CANCELLED']
  return []
}

/** 仅 ACTIVE/PAUSED 可编辑。 */
export function isSubscriptionEditable(current?: string | null): boolean {
  return current === 'ACTIVE' || current === 'PAUSED'
}
