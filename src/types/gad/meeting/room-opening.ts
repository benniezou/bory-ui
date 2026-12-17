export {
  ROOM_FLAG_OPTIONS,
  ROOM_WEEKDAY_OPTIONS,
  roomFlagLabel,
  roomWeekdayLabel
} from '@/types/gad/meeting/room'

export interface RoomOpeningQuery {
  companyId?: string
  pageNum: number
  pageSize: number
  roomId?: string
  weekday?: number
  isOpen?: number
}

export interface RoomOpeningVO {
  id: string
  companyId?: string | null
  roomId?: string | null
  weekday?: number | null
  startTime?: string | null
  endTime?: string | null
  effectiveFrom?: string | null
  effectiveTo?: string | null
  isOpen?: number | boolean | null
  remark?: string | null
  createdAt?: string | null
}

export interface RoomOpeningUpsertPayload {
  companyId: string
  roomId: string
  weekday: number
  startTime: string
  endTime: string
  effectiveFrom?: string | null
  effectiveTo?: string | null
  isOpen?: number
  remark?: string | null
}

export function roomOpeningIsOpen(value?: number | boolean | null): boolean {
  return value === 1 || value === true
}
