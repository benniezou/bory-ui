import type { TagType } from '@/utils/gad/common/display'
import type { MeetingMode, MeetingType } from '@/types/gad/meeting/info'

export type {
  MeetingMode,
  MeetingType
} from '@/types/gad/meeting/info'

export type { RoomLayoutType } from '@/types/gad/meeting/room'

export {
  MEETING_MODE_OPTIONS,
  MEETING_TYPE_OPTIONS,
  meetingModeLabel,
  meetingModeTagType,
  meetingTypeLabel,
  meetingTypeTagType
} from '@/types/gad/meeting/info'

export {
  ROOM_LAYOUT_TYPE_OPTIONS,
  roomLayoutTypeLabel
} from '@/types/gad/meeting/room'

export type ApplicationStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'RETURNED'
  | 'ARRANGED'
  | 'CANCELLED'

export type ApplicationReviewResult = 'APPROVED' | 'REJECTED' | 'RETURNED'

export interface MeetingApplicationQuery {
  companyId?: string
  pageNum: number
  pageSize: number
  meetingType?: string
  meetingMode?: string
  status?: string
  organizerId?: string
  keyword?: string
}

export interface MeetingApplicationRoomVO {
  id?: string | null
  applicationId?: string | null
  roomId?: string | null
  locationId?: string | null
  requiredCapacity?: number | null
  requiredLayout?: string | null
  requiredEquipment?: string | null
  startAt?: string | null
  endAt?: string | null
  remark?: string | null
  createdAt?: string | null
}

export interface MeetingApplicationVO {
  id: string
  companyId?: string | null
  applicationNo?: string | null
  meetingSubject?: string | null
  meetingType?: string | null
  meetingMode?: string | null
  organizerId?: string | null
  organizerDeptId?: string | null
  expectedStartAt?: string | null
  expectedEndAt?: string | null
  expectedAttendeeCount?: number | null
  meetingPurpose?: string | null
  agenda?: string | null
  onlinePlatform?: string | null
  onlineMeetingUrl?: string | null
  status?: string | null
  submittedAt?: string | null
  reviewerId?: string | null
  reviewedAt?: string | null
  reviewResult?: string | null
  reviewComment?: string | null
  createdAt?: string | null
  updatedAt?: string | null
  rooms?: MeetingApplicationRoomVO[] | null
}

export interface MeetingApplicationRoomPayload {
  roomId?: string | null
  locationId?: string | null
  requiredCapacity?: number | null
  requiredLayout?: string | null
  requiredEquipment?: string | null
  startAt?: string | null
  endAt?: string | null
  remark?: string | null
}

export interface MeetingApplicationUpsertPayload {
  companyId: string
  meetingSubject: string
  meetingType: MeetingType
  meetingMode: MeetingMode
  organizerDeptId?: string | null
  expectedStartAt: string
  expectedEndAt: string
  expectedAttendeeCount?: number | null
  meetingPurpose?: string | null
  agenda?: string | null
  onlinePlatform?: string | null
  onlineMeetingUrl?: string | null
  rooms: MeetingApplicationRoomPayload[]
}

export interface MeetingApplicationReviewPayload {
  companyId: string
  reviewResult: ApplicationReviewResult
  reviewComment?: string | null
  attachmentRelationId?: string | null
}

export interface MeetingApplicationActionPayload {
  companyId: string
  reason?: string | null
  changeReason?: string | null
  remark?: string | null
}

export const APPLICATION_STATUS_OPTIONS: Array<{ value: ApplicationStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'SUBMITTED', label: '已提交' },
  { value: 'APPROVED', label: '已通过' },
  { value: 'REJECTED', label: '已拒绝' },
  { value: 'RETURNED', label: '已退回' },
  { value: 'ARRANGED', label: '已安排' },
  { value: 'CANCELLED', label: '已取消' }
]

export const APPLICATION_REVIEW_RESULT_OPTIONS: Array<{
  value: ApplicationReviewResult
  label: string
}> = [
  { value: 'APPROVED', label: '通过' },
  { value: 'REJECTED', label: '拒绝' },
  { value: 'RETURNED', label: '退回' }
]

export const APPLICATION_EDITABLE_STATUSES: string[] = ['DRAFT', 'RETURNED']
export const APPLICATION_SUBMITTABLE_STATUSES: string[] = ['DRAFT', 'RETURNED']
export const APPLICATION_REVIEWABLE_STATUSES: string[] = ['SUBMITTED']
export const APPLICATION_ARRANGEABLE_STATUSES: string[] = ['APPROVED']
export const APPLICATION_CANCELLABLE_STATUSES: string[] = ['DRAFT', 'SUBMITTED', 'APPROVED']

export function applicationStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return APPLICATION_STATUS_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function applicationReviewResultLabel(value?: string | null): string {
  if (!value) return '—'
  return APPLICATION_REVIEW_RESULT_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function applicationStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'DRAFT':
      return 'info'
    case 'SUBMITTED':
      return 'warning'
    case 'APPROVED':
      return 'success'
    case 'REJECTED':
      return 'danger'
    case 'RETURNED':
      return 'warning'
    case 'ARRANGED':
      return 'success'
    case 'CANCELLED':
      return 'info'
    default:
      return 'info'
  }
}

export function applicationReviewResultTagType(value?: string | null): TagType {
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
