import type { TagType } from '@/utils/gad/common/display'

export type MeetingType = 'DAILY' | 'MANAGEMENT' | 'PROJECT' | 'SPECIAL' | 'TRAINING' | 'OTHER'
export type MeetingMode = 'ONLINE' | 'OFFLINE' | 'HYBRID'
export type MeetingStatus =
  | 'PLANNED'
  | 'READY'
  | 'IN_PROGRESS'
  | 'PAUSED'
  | 'COMPLETED'
  | 'POSTPONED'
  | 'CANCELLED'

export interface MeetingInfoQuery {
  companyId?: string
  pageNum: number
  pageSize: number
  meetingType?: string
  meetingMode?: string
  status?: string
  organizerId?: string
  applicationId?: string
  bookingId?: string
  arrangementId?: string
  plannedStartFrom?: string
  plannedStartTo?: string
  keyword?: string
}

export interface MeetingInfoVO {
  id: string
  companyId?: string | null
  meetingNo?: string | null
  applicationId?: string | null
  bookingId?: string | null
  arrangementId?: string | null
  meetingSubject?: string | null
  meetingType?: string | null
  meetingMode?: string | null
  organizerId?: string | null
  organizerDeptId?: string | null
  hostEmployeeId?: string | null
  secretaryEmployeeId?: string | null
  plannedStartAt?: string | null
  plannedEndAt?: string | null
  actualStartAt?: string | null
  actualEndAt?: string | null
  onlinePlatform?: string | null
  onlineMeetingUrl?: string | null
  meetingPassword?: string | null
  agenda?: string | null
  attendeeCount?: number | null
  actualAttendeeCount?: number | null
  status?: string | null
  postponeReason?: string | null
  cancelReason?: string | null
  dataVersion?: number | null
  remark?: string | null
  createdBy?: string | null
  createdAt?: string | null
  updatedBy?: string | null
  updatedAt?: string | null
}

export interface MeetingInfoUpsertPayload {
  companyId: string
  applicationId?: string | null
  bookingId?: string | null
  arrangementId?: string | null
  meetingSubject: string
  meetingType: MeetingType
  meetingMode: MeetingMode
  organizerId: string
  organizerDeptId?: string | null
  hostEmployeeId?: string | null
  secretaryEmployeeId?: string | null
  plannedStartAt: string
  plannedEndAt: string
  onlinePlatform?: string | null
  onlineMeetingUrl?: string | null
  meetingPassword?: string | null
  agenda?: string | null
  attendeeCount?: number | null
  remark?: string | null
  dataVersion?: number | null
}

export interface MeetingInfoActionPayload {
  companyId: string
  reason?: string | null
  changeReason?: string | null
  remark?: string | null
  plannedStartAt?: string | null
  plannedEndAt?: string | null
  dataVersion: number
}

export const MEETING_TYPE_OPTIONS: Array<{ value: MeetingType; label: string }> = [
  { value: 'DAILY', label: '例会' },
  { value: 'MANAGEMENT', label: '经营分析会' },
  { value: 'PROJECT', label: '项目会' },
  { value: 'SPECIAL', label: '专题会' },
  { value: 'TRAINING', label: '培训会' },
  { value: 'OTHER', label: '其他' }
]

export const MEETING_MODE_OPTIONS: Array<{ value: MeetingMode; label: string }> = [
  { value: 'OFFLINE', label: '线下' },
  { value: 'ONLINE', label: '线上' },
  { value: 'HYBRID', label: '混合' }
]

export const MEETING_STATUS_OPTIONS: Array<{ value: MeetingStatus; label: string }> = [
  { value: 'PLANNED', label: '已计划' },
  { value: 'READY', label: '已就绪' },
  { value: 'IN_PROGRESS', label: '进行中' },
  { value: 'PAUSED', label: '已暂停' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'POSTPONED', label: '已延期' },
  { value: 'CANCELLED', label: '已取消' }
]

export const MEETING_EDITABLE_STATUSES: string[] = ['PLANNED', 'READY', 'POSTPONED']
export const MEETING_READY_FROM_STATUSES: string[] = ['PLANNED']
export const MEETING_POSTPONABLE_STATUSES: string[] = ['PLANNED', 'READY']
export const MEETING_RESCHEDULABLE_STATUSES: string[] = ['POSTPONED']
export const MEETING_CANCELLABLE_STATUSES: string[] = ['PLANNED', 'READY', 'POSTPONED']

export function meetingTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return MEETING_TYPE_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function meetingModeLabel(value?: string | null): string {
  if (!value) return '—'
  return MEETING_MODE_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function meetingStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return MEETING_STATUS_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function meetingTypeTagType(value?: string | null): TagType {
  switch (value) {
    case 'DAILY':
      return 'info'
    case 'MANAGEMENT':
      return 'warning'
    case 'PROJECT':
      return 'success'
    case 'SPECIAL':
      return 'danger'
    case 'TRAINING':
      return 'success'
    default:
      return 'info'
  }
}

export function meetingModeTagType(value?: string | null): TagType {
  switch (value) {
    case 'ONLINE':
      return 'success'
    case 'HYBRID':
      return 'warning'
    case 'OFFLINE':
      return 'info'
    default:
      return 'info'
  }
}

export function meetingStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'PLANNED':
      return 'info'
    case 'READY':
      return 'success'
    case 'IN_PROGRESS':
      return 'warning'
    case 'PAUSED':
      return 'warning'
    case 'COMPLETED':
      return 'success'
    case 'POSTPONED':
      return 'danger'
    case 'CANCELLED':
      return 'info'
    default:
      return 'info'
  }
}
