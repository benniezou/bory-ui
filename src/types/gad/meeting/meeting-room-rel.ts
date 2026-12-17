import type { TagType } from '@/utils/gad/common/display'

export type RoomUsageType = 'MAIN' | 'BRANCH' | 'WAITING' | 'OTHER'

export interface MeetingRoomRelQuery {
  companyId?: string
  meetingId?: string
  roomId?: string
  usageType?: string
}

export interface MeetingRoomRelVO {
  id: string
  meetingId?: string | null
  roomId?: string | null
  layoutId?: string | null
  usageType?: string | null
  startAt?: string | null
  endAt?: string | null
  roomNameSnapshot?: string | null
  locationSnapshot?: string | null
  capacitySnapshot?: number | null
  createdAt?: string | null
}

export interface MeetingRoomRelUpsertPayload {
  companyId: string
  meetingId: string
  roomId: string
  layoutId?: string | null
  usageType?: string | null
  startAt: string
  endAt: string
}

export const ROOM_USAGE_TYPE_OPTIONS: Array<{ value: RoomUsageType; label: string }> = [
  { value: 'MAIN', label: '主会场' },
  { value: 'BRANCH', label: '分会场' },
  { value: 'WAITING', label: '候场室' },
  { value: 'OTHER', label: '其他' }
]

export function roomUsageTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return ROOM_USAGE_TYPE_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function roomUsageTypeTagType(value?: string | null): TagType {
  switch (value) {
    case 'MAIN':
      return 'success'
    case 'BRANCH':
      return 'warning'
    case 'WAITING':
      return 'info'
    default:
      return 'info'
  }
}
