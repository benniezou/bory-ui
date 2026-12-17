import type { TagType } from '@/utils/gad/common/display'

export type NotificationRecipientType = 'EMPLOYEE' | 'VISITOR' | 'OTHER'
export type NotificationTypeCode = 'INVITATION' | 'CHANGE' | 'CANCEL' | 'REMINDER'
export type NotificationChannel = 'SYSTEM' | 'EMAIL' | 'SMS' | 'OTHER'
export type NotificationSendStatus = 'PENDING' | 'SENT' | 'FAILED' | 'CANCELLED'

export interface MeetingNotificationQuery {
  companyId: string
  meetingId?: string
  recipientType?: string
  notificationType?: string
  channel?: string
  sendStatus?: string
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface MeetingNotificationVO {
  id: string
  companyId?: string | null
  meetingId?: string | null
  attendeeId?: string | null
  recipientType?: string | null
  recipientId?: string | null
  recipientName?: string | null
  notificationType?: string | null
  channel?: string | null
  contentSnapshot?: string | null
  sendStatus?: string | null
  sentAt?: string | null
  failureReason?: string | null
  createdBy?: string | null
  createdAt?: string | null
}

export interface MeetingNotificationCreatePayload {
  companyId: string | number
  meetingId?: string
  attendeeId?: string
  recipientType: string
  recipientId?: string
  recipientName: string
  notificationType: string
  channel: string
  contentSnapshot?: string
}

export interface MeetingNotificationActionPayload {
  companyId: string | number
  failureReason?: string
  reason?: string
}

export const NOTIFICATION_RECIPIENT_TYPE_OPTIONS: Array<{
  value: NotificationRecipientType
  label: string
}> = [
  { value: 'EMPLOYEE', label: 'EMPLOYEE（员工）' },
  { value: 'VISITOR', label: 'VISITOR（访客）' },
  { value: 'OTHER', label: 'OTHER（其他）' }
]

export const NOTIFICATION_TYPE_OPTIONS: Array<{ value: NotificationTypeCode; label: string }> = [
  { value: 'INVITATION', label: 'INVITATION（会议邀请）' },
  { value: 'CHANGE', label: 'CHANGE（变更通知）' },
  { value: 'CANCEL', label: 'CANCEL（取消通知）' },
  { value: 'REMINDER', label: 'REMINDER（会前提醒）' }
]

export const NOTIFICATION_CHANNEL_OPTIONS: Array<{ value: NotificationChannel; label: string }> = [
  { value: 'SYSTEM', label: 'SYSTEM（站内信）' },
  { value: 'EMAIL', label: 'EMAIL（邮件）' },
  { value: 'SMS', label: 'SMS（短信）' },
  { value: 'OTHER', label: 'OTHER（其他）' }
]

export const NOTIFICATION_SEND_STATUS_OPTIONS: Array<{
  value: NotificationSendStatus
  label: string
}> = [
  { value: 'PENDING', label: 'PENDING（待发送）' },
  { value: 'SENT', label: 'SENT（已发送）' },
  { value: 'FAILED', label: 'FAILED（发送失败）' },
  { value: 'CANCELLED', label: 'CANCELLED（已取消）' }
]

export const NOTIFICATION_NAME_MAX_LEN = 128
export const NOTIFICATION_CONTENT_MAX_LEN = 20000
export const NOTIFICATION_FAILURE_REASON_MAX_LEN = 1000
export const NOTIFICATION_REASON_MAX_LEN = 1000

export function notificationRecipientTypeLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'EMPLOYEE') return '员工'
  if (value === 'VISITOR') return '访客'
  if (value === 'OTHER') return '其他'
  return value
}

export function notificationTypeLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'INVITATION') return '会议邀请'
  if (value === 'CHANGE') return '变更通知'
  if (value === 'CANCEL') return '取消通知'
  if (value === 'REMINDER') return '会前提醒'
  return value
}

export function notificationChannelLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'SYSTEM') return '站内信'
  if (value === 'EMAIL') return '邮件'
  if (value === 'SMS') return '短信'
  if (value === 'OTHER') return '其他'
  return value
}

export function notificationSendStatusLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'PENDING') return '待发送'
  if (value === 'SENT') return '已发送'
  if (value === 'FAILED') return '发送失败'
  if (value === 'CANCELLED') return '已取消'
  return value
}

export function notificationSendStatusTagType(value?: string | null): TagType {
  if (value === 'PENDING') return 'info'
  if (value === 'SENT') return 'success'
  if (value === 'FAILED') return 'danger'
  if (value === 'CANCELLED') return 'warning'
  return 'info'
}

export function canSendNotification(status?: string | null): boolean {
  return status === 'PENDING'
}

export function canFailNotification(status?: string | null): boolean {
  return status === 'PENDING'
}

export function canCancelNotification(status?: string | null): boolean {
  return status === 'PENDING'
}
