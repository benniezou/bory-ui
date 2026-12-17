import type { TagType } from '@/utils/gad/common/display'
import type { MeetingMode, MeetingType } from '@/types/gad/meeting/info'

export type { MeetingMode, MeetingType } from '@/types/gad/meeting/info'

export {
  MEETING_MODE_OPTIONS,
  MEETING_TYPE_OPTIONS,
  meetingModeLabel,
  meetingModeTagType,
  meetingTypeLabel,
  meetingTypeTagType
} from '@/types/gad/meeting/info'

export type BookingType = 'FIXED' | 'TEMPORARY'

export type BookingStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'COMPLETED'

export type RecurrenceType = 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY'

export type BookingReviewResult = 'APPROVED' | 'REJECTED' | 'RETURNED'

export type BookingRoomStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED'

export interface MeetingBookingQuery {
  companyId?: string
  pageNum: number
  pageSize: number
  bookingType?: string
  status?: string
  meetingMode?: string
  applicantId?: string
  keyword?: string
}

export interface MeetingBookingRoomVO {
  id?: string | null
  bookingId?: string | null
  roomId?: string | null
  layoutId?: string | null
  expectedCapacity?: number | null
  startAt?: string | null
  endAt?: string | null
  status?: string | null
  conflictSnapshot?: string | null
  createdAt?: string | null
}

export interface MeetingBookingVO {
  id: string
  companyId?: string | null
  bookingNo?: string | null
  bookingType?: string | null
  applicantId?: string | null
  applicantDeptId?: string | null
  meetingSubject?: string | null
  meetingType?: string | null
  meetingMode?: string | null
  expectedAttendeeCount?: number | null
  startAt?: string | null
  endAt?: string | null
  recurrenceType?: string | null
  recurrenceConfig?: string | null
  status?: string | null
  submittedAt?: string | null
  reviewerId?: string | null
  reviewedAt?: string | null
  reviewResult?: string | null
  reviewComment?: string | null
  confirmedAt?: string | null
  cancelReason?: string | null
  createdAt?: string | null
  updatedAt?: string | null
  rooms?: MeetingBookingRoomVO[] | null
}

export interface MeetingBookingRoomPayload {
  roomId: string
  layoutId?: string | null
  expectedCapacity?: number | null
  startAt?: string | null
  endAt?: string | null
}

export interface MeetingBookingUpsertPayload {
  companyId: string
  bookingType: BookingType
  applicantDeptId?: string | null
  meetingSubject: string
  meetingType?: MeetingType | null
  meetingMode: MeetingMode
  expectedAttendeeCount?: number | null
  startAt: string
  endAt: string
  recurrenceType: RecurrenceType
  recurrenceConfig?: string | null
  rooms: MeetingBookingRoomPayload[]
}

export interface MeetingBookingReviewPayload {
  companyId: string
  reviewResult: BookingReviewResult
  reviewComment?: string | null
  attachmentRelationId?: string | null
}

export interface MeetingBookingActionPayload {
  companyId: string
  reason?: string | null
  changeReason?: string | null
}

export const BOOKING_TYPE_OPTIONS: Array<{ value: BookingType; label: string }> = [
  { value: 'FIXED', label: '固定预约' },
  { value: 'TEMPORARY', label: '临时预约' }
]

export const BOOKING_STATUS_OPTIONS: Array<{ value: BookingStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'SUBMITTED', label: '已提交' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'REJECTED', label: '已拒绝' },
  { value: 'CANCELLED', label: '已取消' },
  { value: 'COMPLETED', label: '已完成' }
]

export const RECURRENCE_TYPE_OPTIONS: Array<{ value: RecurrenceType; label: string }> = [
  { value: 'NONE', label: '不重复' },
  { value: 'DAILY', label: '每日' },
  { value: 'WEEKLY', label: '每周' },
  { value: 'MONTHLY', label: '每月' }
]

export const BOOKING_REVIEW_RESULT_OPTIONS: Array<{
  value: BookingReviewResult
  label: string
}> = [
  { value: 'APPROVED', label: '通过' },
  { value: 'REJECTED', label: '拒绝' },
  { value: 'RETURNED', label: '退回' }
]

export const BOOKING_ROOM_STATUS_OPTIONS: Array<{ value: BookingRoomStatus; label: string }> = [
  { value: 'PENDING', label: '待确认' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'REJECTED', label: '已拒绝' },
  { value: 'CANCELLED', label: '已取消' }
]

export const BOOKING_EDITABLE_STATUSES: string[] = ['DRAFT']
export const BOOKING_SUBMITTABLE_STATUSES: string[] = ['DRAFT', 'REJECTED']
export const BOOKING_REVIEWABLE_STATUSES: string[] = ['SUBMITTED']
export const BOOKING_CANCELLABLE_STATUSES: string[] = ['DRAFT', 'SUBMITTED', 'CONFIRMED']
export const BOOKING_COMPLETABLE_STATUSES: string[] = ['CONFIRMED']

export function bookingTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return BOOKING_TYPE_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function bookingStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return BOOKING_STATUS_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function recurrenceTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return RECURRENCE_TYPE_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function bookingReviewResultLabel(value?: string | null): string {
  if (!value) return '—'
  return BOOKING_REVIEW_RESULT_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function bookingRoomStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return BOOKING_ROOM_STATUS_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function bookingTypeTagType(value?: string | null): TagType {
  switch (value) {
    case 'FIXED':
      return 'success'
    case 'TEMPORARY':
      return 'warning'
    default:
      return 'info'
  }
}

export function bookingStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'DRAFT':
      return 'info'
    case 'SUBMITTED':
      return 'warning'
    case 'CONFIRMED':
      return 'success'
    case 'REJECTED':
      return 'danger'
    case 'CANCELLED':
      return 'info'
    case 'COMPLETED':
      return 'success'
    default:
      return 'info'
  }
}

export function bookingReviewResultTagType(value?: string | null): TagType {
  switch (value) {
    case 'APPROVED':
      return 'success'
    case 'REJECTED':
      return 'danger'
    case 'RETURNED':
      return 'warning'
    default:
      return 'info'
  }
}

export function bookingRoomStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'PENDING':
      return 'warning'
    case 'CONFIRMED':
      return 'success'
    case 'REJECTED':
      return 'danger'
    case 'CANCELLED':
      return 'info'
    default:
      return 'info'
  }
}
