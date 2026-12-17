import type { RoomConfigStatus, RoomLayoutType } from '@/types/gad/meeting/room'
import type { TagType } from '@/utils/gad/common/display'

export type { RoomConfigStatus, RoomLayoutType }
export {
  ROOM_CONFIG_STATUS_OPTIONS,
  ROOM_FLAG_OPTIONS,
  ROOM_LAYOUT_TYPE_OPTIONS,
  roomConfigStatusLabel,
  roomConfigStatusTagType,
  roomFlagLabel,
  roomLayoutTypeLabel
} from '@/types/gad/meeting/room'

export interface RoomLayoutQuery {
  companyId?: string
  pageNum: number
  pageSize: number
  roomId?: string
  layoutType?: string
  status?: string
  keyword?: string
}

export interface RoomLayoutVO {
  id: string
  companyId?: string | null
  roomId?: string | null
  layoutCode?: string | null
  layoutName?: string | null
  layoutType?: string | null
  seatCount?: number | null
  layoutConfig?: string | null
  isDefault?: number | boolean | null
  status?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface RoomLayoutUpsertPayload {
  companyId: string
  roomId: string
  layoutCode: string
  layoutName: string
  layoutType: RoomLayoutType
  seatCount: number
  layoutConfig?: string | null
  isDefault?: number
}

export interface RoomLayoutStatusPayload {
  companyId: string
  targetStatus: RoomConfigStatus
  reason?: string | null
}

export function roomLayoutTypeTagType(value?: string | null): TagType {
  switch (value) {
    case 'THEATER':
      return 'info'
    case 'CLASSROOM':
      return 'success'
    case 'U_SHAPE':
      return 'warning'
    case 'BOARDROOM':
      return 'danger'
    case 'ROUND':
      return 'success'
    default:
      return 'info'
  }
}

export function roomLayoutDefaultYes(value?: number | boolean | null): boolean {
  return value === 1 || value === true
}
