import type { TagType } from '@/utils/gad/common/display'

export type ArrangementType = 'APPLICATION' | 'BOOKING' | 'ADJUSTMENT'

export type ArrangementConfirmStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED'

export type ArrangementRoomStatus = 'ARRANGED' | 'CONFIRMED' | 'CANCELLED'

export interface MeetingArrangementQuery {
  companyId?: string
  pageNum: number
  pageSize: number
  arrangementType?: string
  confirmStatus?: string
  applicationId?: string
  bookingId?: string
  keyword?: string
}

export interface MeetingArrangementRoomVO {
  id?: string | null
  arrangementId?: string | null
  roomId?: string | null
  layoutId?: string | null
  startAt?: string | null
  endAt?: string | null
  capacitySnapshot?: number | null
  locationSnapshot?: string | null
  roomStatusSnapshot?: string | null
  status?: string | null
  createdAt?: string | null
}

export interface MeetingArrangementVO {
  id: string
  companyId?: string | null
  arrangementNo?: string | null
  applicationId?: string | null
  bookingId?: string | null
  arrangementType?: string | null
  arrangedBy?: string | null
  arrangedAt?: string | null
  confirmStatus?: string | null
  confirmedBy?: string | null
  confirmedAt?: string | null
  remark?: string | null
  createdAt?: string | null
  rooms?: MeetingArrangementRoomVO[] | null
}

export interface MeetingArrangementRoomPayload {
  roomId: string
  layoutId?: string | null
  startAt: string
  endAt: string
}

export interface MeetingArrangementUpsertPayload {
  companyId: string
  arrangementType: ArrangementType
  applicationId?: string | null
  bookingId?: string | null
  remark?: string | null
  rooms: MeetingArrangementRoomPayload[]
}

export interface MeetingArrangementActionPayload {
  companyId: string
  reason?: string | null
  changeReason?: string | null
  remark?: string | null
  attachmentRelationId?: string | null
}

export const ARRANGEMENT_TYPE_OPTIONS: Array<{ value: ArrangementType; label: string }> = [
  { value: 'APPLICATION', label: '申请安排' },
  { value: 'BOOKING', label: '预约安排' },
  { value: 'ADJUSTMENT', label: '调整安排' }
]

export const ARRANGEMENT_CONFIRM_STATUS_OPTIONS: Array<{
  value: ArrangementConfirmStatus
  label: string
}> = [
  { value: 'PENDING', label: '待确认' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'REJECTED', label: '已驳回' }
]

export const ARRANGEMENT_ROOM_STATUS_OPTIONS: Array<{
  value: ArrangementRoomStatus
  label: string
}> = [
  { value: 'ARRANGED', label: '已安排' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'CANCELLED', label: '已取消' }
]

export const ARRANGEMENT_EDITABLE_STATUSES: string[] = ['PENDING']
export const ARRANGEMENT_CONFIRMABLE_STATUSES: string[] = ['PENDING']
export const ARRANGEMENT_REJECTABLE_STATUSES: string[] = ['PENDING']
export const ARRANGEMENT_SOURCE_APPLICATION_STATUSES: string[] = ['APPROVED', 'ARRANGED']
export const ARRANGEMENT_SOURCE_BOOKING_STATUSES: string[] = ['SUBMITTED', 'CONFIRMED']

export function arrangementTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return ARRANGEMENT_TYPE_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function arrangementConfirmStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return ARRANGEMENT_CONFIRM_STATUS_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function arrangementRoomStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return ARRANGEMENT_ROOM_STATUS_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function arrangementTypeTagType(value?: string | null): TagType {
  switch (value) {
    case 'APPLICATION':
      return 'warning'
    case 'BOOKING':
      return 'success'
    case 'ADJUSTMENT':
      return 'info'
    default:
      return 'info'
  }
}

export function arrangementConfirmStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'PENDING':
      return 'warning'
    case 'CONFIRMED':
      return 'success'
    case 'REJECTED':
      return 'danger'
    default:
      return 'info'
  }
}

export function arrangementRoomStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'ARRANGED':
      return 'warning'
    case 'CONFIRMED':
      return 'success'
    case 'CANCELLED':
      return 'info'
    default:
      return 'info'
  }
}
