import type { TagType } from '@/utils/gad/common/display'

export type AttendeeType = 'INTERNAL' | 'EXTERNAL'
export type AttendeeRole = 'HOST' | 'CHAIRMAN' | 'ATTENDEE' | 'OBSERVER' | 'RECORDER'
export type InvitationStatus = 'PENDING' | 'INVITED' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED'
export type AttendanceStatus = 'NOT_CHECKED' | 'PRESENT' | 'LATE' | 'ABSENT' | 'LEAVE'
export type AttendeeRespondAction = 'ACCEPT' | 'DECLINE' | 'CANCEL'
export type AttendeeAttendanceAction = 'CHECK_IN' | 'LATE' | 'CHECK_OUT' | 'LEAVE' | 'ABSENT'

export interface MeetingAttendeeQuery {
  companyId?: string
  pageNum: number
  pageSize: number
  meetingId?: string
  attendeeType?: string
  attendeeRole?: string
  invitationStatus?: string
  attendanceStatus?: string
  keyword?: string
}

export interface MeetingAttendeeVO {
  id: string
  companyId?: string | null
  meetingId?: string | null
  attendeeType?: string | null
  employeeId?: string | null
  visitorId?: string | null
  attendeeName?: string | null
  deptId?: string | null
  mobile?: string | null
  email?: string | null
  attendeeRole?: string | null
  isRequired?: number | boolean | null
  invitationStatus?: string | null
  attendanceStatus?: string | null
  checkInAt?: string | null
  checkOutAt?: string | null
  remark?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface MeetingAttendeeUpsertPayload {
  companyId: string
  meetingId: string
  attendeeType: AttendeeType
  employeeId?: string | null
  visitorId?: string | null
  attendeeName: string
  deptId?: string | null
  mobile?: string | null
  email?: string | null
  attendeeRole?: AttendeeRole | null
  isRequired?: number
  remark?: string | null
  changeReason?: string | null
}

export interface MeetingAttendeeActionPayload {
  companyId: string
  reason?: string | null
  changeReason?: string | null
  remark?: string | null
}

export interface MeetingAttendeeRespondPayload extends MeetingAttendeeActionPayload {
  response: AttendeeRespondAction
}

export interface MeetingAttendeeAttendancePayload extends MeetingAttendeeActionPayload {
  action: AttendeeAttendanceAction
  checkInAt?: string | null
  checkOutAt?: string | null
}

export const ATTENDEE_TYPE_OPTIONS: Array<{ value: AttendeeType; label: string }> = [
  { value: 'INTERNAL', label: '内部员工' },
  { value: 'EXTERNAL', label: '外部访客' }
]

export const ATTENDEE_ROLE_OPTIONS: Array<{ value: AttendeeRole; label: string }> = [
  { value: 'HOST', label: '主持人' },
  { value: 'CHAIRMAN', label: '主席' },
  { value: 'ATTENDEE', label: '参会人' },
  { value: 'OBSERVER', label: '列席' },
  { value: 'RECORDER', label: '记录人' }
]

export const INVITATION_STATUS_OPTIONS: Array<{ value: InvitationStatus; label: string }> = [
  { value: 'PENDING', label: '待邀请' },
  { value: 'INVITED', label: '已邀请' },
  { value: 'ACCEPTED', label: '已接受' },
  { value: 'DECLINED', label: '已拒绝' },
  { value: 'CANCELLED', label: '已取消' }
]

export const ATTENDANCE_STATUS_OPTIONS: Array<{ value: AttendanceStatus; label: string }> = [
  { value: 'NOT_CHECKED', label: '未签到' },
  { value: 'PRESENT', label: '已签到' },
  { value: 'LATE', label: '迟到' },
  { value: 'ABSENT', label: '缺席' },
  { value: 'LEAVE', label: '请假' }
]

export const ATTENDEE_RESPOND_OPTIONS: Array<{ value: AttendeeRespondAction; label: string }> = [
  { value: 'ACCEPT', label: '接受邀请' },
  { value: 'DECLINE', label: '拒绝邀请' },
  { value: 'CANCEL', label: '取消邀请' }
]

export const ATTENDEE_ATTENDANCE_ACTION_OPTIONS: Array<{
  value: AttendeeAttendanceAction
  label: string
}> = [
  { value: 'CHECK_IN', label: '签到' },
  { value: 'LATE', label: '标记迟到' },
  { value: 'CHECK_OUT', label: '签退' },
  { value: 'LEAVE', label: '标记请假' },
  { value: 'ABSENT', label: '标记缺席' }
]

const INVITABLE_STATUSES: string[] = ['PENDING', 'INVITED', 'ACCEPTED', 'DECLINED']
const RESPONDABLE_STATUSES: string[] = ['INVITED']
const CANCELLABLE_STATUSES: string[] = ['PENDING', 'INVITED']
const CHECKIN_ALLOWED_STATUSES: string[] = ['NOT_CHECKED']
const CHECKOUT_ALLOWED_STATUSES: string[] = ['PRESENT', 'LATE']

export function attendeeTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return ATTENDEE_TYPE_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function attendeeRoleLabel(value?: string | null): string {
  if (!value) return '—'
  return ATTENDEE_ROLE_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function invitationStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return INVITATION_STATUS_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function attendanceStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return ATTENDANCE_STATUS_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function attendeeRespondLabel(value?: string | null): string {
  if (!value) return '—'
  return ATTENDEE_RESPOND_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function attendeeAttendanceActionLabel(value?: string | null): string {
  if (!value) return '—'
  return ATTENDEE_ATTENDANCE_ACTION_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function attendeeTypeTagType(value?: string | null): TagType {
  return value === 'INTERNAL' ? 'success' : 'warning'
}

export function attendeeRoleTagType(value?: string | null): TagType {
  switch (value) {
    case 'HOST':
      return 'danger'
    case 'CHAIRMAN':
      return 'warning'
    case 'RECORDER':
      return 'success'
    case 'OBSERVER':
      return 'info'
    default:
      return 'info'
  }
}

export function invitationStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'PENDING':
      return 'info'
    case 'INVITED':
      return 'warning'
    case 'ACCEPTED':
      return 'success'
    case 'DECLINED':
      return 'danger'
    case 'CANCELLED':
      return 'info'
    default:
      return 'info'
  }
}

export function attendanceStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'PRESENT':
      return 'success'
    case 'LATE':
      return 'warning'
    case 'ABSENT':
      return 'danger'
    case 'LEAVE':
      return 'info'
    default:
      return 'info'
  }
}

export function attendeeRequiredYes(value?: number | boolean | null): boolean {
  return value === 1 || value === true
}

export function attendeeInvitable(invitationStatus?: string | null): boolean {
  return invitationStatus !== null && invitationStatus !== undefined
    && INVITABLE_STATUSES.includes(invitationStatus)
}

export function attendeeRespondOptions(
  invitationStatus?: string | null
): Array<{ value: AttendeeRespondAction; label: string }> {
  const allowed: AttendeeRespondAction[] = []
  if (invitationStatus && RESPONDABLE_STATUSES.includes(invitationStatus)) {
    allowed.push('ACCEPT', 'DECLINE')
  }
  if (invitationStatus && CANCELLABLE_STATUSES.includes(invitationStatus)) {
    allowed.push('CANCEL')
  }
  return ATTENDEE_RESPOND_OPTIONS.filter((item) => allowed.includes(item.value))
}

export function attendeeAttendanceActionOptions(
  attendanceStatus?: string | null
): Array<{ value: AttendeeAttendanceAction; label: string }> {
  if (!attendanceStatus) return []
  if (CHECKIN_ALLOWED_STATUSES.includes(attendanceStatus)) {
    return ATTENDEE_ATTENDANCE_ACTION_OPTIONS.filter((item) =>
      ['CHECK_IN', 'LATE', 'LEAVE', 'ABSENT'].includes(item.value)
    )
  }
  if (CHECKOUT_ALLOWED_STATUSES.includes(attendanceStatus)) {
    return ATTENDEE_ATTENDANCE_ACTION_OPTIONS.filter((item) => item.value === 'CHECK_OUT')
  }
  return []
}
