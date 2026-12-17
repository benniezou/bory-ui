import type { TagType } from '@/utils/gad/common/display'

export type MeetingMinutesStatus = 'DRAFT' | 'CONFIRMED' | 'PUBLISHED' | 'ARCHIVED'

export interface MeetingMinutesQuery {
  companyId: string
  meetingId?: string
  status?: string
  recorderId?: string
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface MeetingMinutesVO {
  id: string
  companyId?: string | null
  minutesNo?: string | null
  meetingId?: string | null
  minutesTitle?: string | null
  minutesContent?: string | null
  recorderId?: string | null
  recordedAt?: string | null
  versionNo?: number | null
  status?: string | null
  confirmedBy?: string | null
  confirmedAt?: string | null
  publishedAt?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface MeetingMinutesVersionVO {
  id: string
  minutesId?: string | null
  versionNo?: number | null
  contentSnapshot?: string | null
  changeReason?: string | null
  operatorId?: string | null
  operatedAt?: string | null
  createdAt?: string | null
}

export interface MeetingMinutesUpsertPayload {
  companyId: string | number
  meetingId?: string
  minutesTitle?: string
  minutesContent?: string | null
  recorderId?: string
  recordedAt?: string
  changeReason?: string
}

export interface MeetingMinutesActionPayload {
  companyId: string | number
  reason?: string
}

export const MEETING_MINUTES_STATUS_OPTIONS: Array<{ value: MeetingMinutesStatus; label: string }> = [
  { value: 'DRAFT', label: 'DRAFT（草稿）' },
  { value: 'CONFIRMED', label: 'CONFIRMED（已确认）' },
  { value: 'PUBLISHED', label: 'PUBLISHED（已发布）' },
  { value: 'ARCHIVED', label: 'ARCHIVED（已归档）' }
]

export const MINUTES_TITLE_MAX_LEN = 255
export const MINUTES_CONTENT_MAX_LEN = 20000
export const MINUTES_CHANGE_REASON_MAX_LEN = 1000
export const MINUTES_REASON_MAX_LEN = 1000

export function meetingMinutesStatusLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'DRAFT') return '草稿'
  if (value === 'CONFIRMED') return '已确认'
  if (value === 'PUBLISHED') return '已发布'
  if (value === 'ARCHIVED') return '已归档'
  return value
}

export function meetingMinutesStatusTagType(value?: string | null): TagType {
  if (value === 'DRAFT') return 'info'
  if (value === 'CONFIRMED') return 'warning'
  if (value === 'PUBLISHED') return 'success'
  if (value === 'ARCHIVED') return 'info'
  return 'info'
}

export function isMinutesEditable(status?: string | null): boolean {
  return status === 'DRAFT' || status === 'CONFIRMED' || status === 'PUBLISHED'
}

export function canConfirmMinutes(status?: string | null): boolean {
  return status === 'DRAFT'
}

export function canPublishMinutes(status?: string | null): boolean {
  return status === 'CONFIRMED'
}

export function canArchiveMinutes(status?: string | null): boolean {
  return status === 'PUBLISHED'
}
