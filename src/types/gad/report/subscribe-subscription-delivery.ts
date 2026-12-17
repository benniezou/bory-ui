import type { TagType } from '@/utils/gad/common/display'

/** GAD-11 报表订阅发送记录（gad_report_subscription_delivery）类型契约，基路径 `/gad/report/subscription-delivery`。 */

export type ReportSubscriptionDeliveryChannel = 'IN_APP' | 'EMAIL' | 'OTHER'
export type ReportSubscriptionDeliveryStatus = 'PENDING' | 'SENDING' | 'SUCCESS' | 'FAILED'

export interface ReportSubscriptionDeliveryQuery {
  companyId: string
  pageNum: number
  pageSize: number
  subscriptionId?: string
  reportRunId?: string
  deliveryChannel?: string
  deliveryStatus?: string
  keyword?: string
}

export interface ReportSubscriptionDeliveryCreatePayload {
  companyId: string
  subscriptionId: string
  reportRunId?: string | null
  deliveryChannel: ReportSubscriptionDeliveryChannel
  recipientSnapshot: string
  reason?: string | null
}

export interface ReportSubscriptionDeliveryActionPayload {
  errorMessage?: string | null
  reason?: string | null
}

export interface ReportSubscriptionDeliveryVO {
  id: string
  companyId: string | null
  subscriptionId: string | null
  reportRunId: string | null
  deliveryNo: string | null
  deliveryChannel: string | null
  recipientSnapshot: string | null
  deliveryStatus: string | null
  errorMessage: string | null
  sentAt: string | null
  createdAt: string | null
}

export const REPORT_SUBSCRIPTION_DELIVERY_CHANNEL_LABELS: Record<
  ReportSubscriptionDeliveryChannel,
  string
> = {
  IN_APP: '站内信',
  EMAIL: '邮件',
  OTHER: '其他'
}

export const REPORT_SUBSCRIPTION_DELIVERY_CHANNEL_OPTIONS: Array<{
  value: ReportSubscriptionDeliveryChannel
  label: string
}> = [
  { value: 'IN_APP', label: '站内信' },
  { value: 'EMAIL', label: '邮件' },
  { value: 'OTHER', label: '其他' }
]

export const REPORT_SUBSCRIPTION_DELIVERY_STATUS_LABELS: Record<
  ReportSubscriptionDeliveryStatus,
  string
> = {
  PENDING: '待发送',
  SENDING: '发送中',
  SUCCESS: '发送成功',
  FAILED: '发送失败'
}

export const REPORT_SUBSCRIPTION_DELIVERY_STATUS_OPTIONS: Array<{
  value: ReportSubscriptionDeliveryStatus
  label: string
}> = [
  { value: 'PENDING', label: '待发送' },
  { value: 'SENDING', label: '发送中' },
  { value: 'SUCCESS', label: '发送成功' },
  { value: 'FAILED', label: '发送失败' }
]

export const REPORT_SUBSCRIPTION_DELIVERY_RECIPIENT_MAX_LEN = 1000

export function subscriptionDeliveryChannelLabel(value?: string | null): string {
  if (!value) return '—'
  return (
    REPORT_SUBSCRIPTION_DELIVERY_CHANNEL_LABELS[value as ReportSubscriptionDeliveryChannel] ?? value
  )
}

export function subscriptionDeliveryStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return (
    REPORT_SUBSCRIPTION_DELIVERY_STATUS_LABELS[value as ReportSubscriptionDeliveryStatus] ?? value
  )
}

export function subscriptionDeliveryStatusTagType(value?: string | null): TagType {
  if (value === 'SUCCESS') return 'success'
  if (value === 'SENDING') return 'warning'
  if (value === 'FAILED') return 'danger'
  return 'info'
}

/** 发送记录状态机：PENDING/FAILED→SENDING，SENDING→SUCCESS/FAILED；SUCCESS 终态。 */
export function allowedDeliveryTargets(
  current?: string | null
): ReportSubscriptionDeliveryStatus[] {
  if (current === 'PENDING' || current === 'FAILED') return ['SENDING']
  if (current === 'SENDING') return ['SUCCESS', 'FAILED']
  return []
}

export function isDeliverySendable(current?: string | null): boolean {
  return current === 'PENDING' || current === 'FAILED'
}
