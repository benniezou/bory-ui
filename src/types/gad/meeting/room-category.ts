import type { TagType } from '@/utils/gad/common/display'
import {
  ROOM_CONFIG_STATUS_OPTIONS,
  ROOM_SCOPE_TYPE_OPTIONS,
  roomConfigStatusLabel,
  roomConfigStatusTagType,
  roomScopeTypeLabel,
  roomScopeTypeTagType,
  type RoomConfigStatus,
  type RoomScopeType
} from '@/types/gad/meeting/room'

export {
  ROOM_CONFIG_STATUS_OPTIONS,
  ROOM_SCOPE_TYPE_OPTIONS,
  roomConfigStatusLabel,
  roomConfigStatusTagType,
  roomScopeTypeLabel,
  roomScopeTypeTagType
}

export type { RoomConfigStatus, RoomScopeType }

export interface MeetingRoomCategoryQuery {
  companyId?: string
  pageNum: number
  pageSize: number
  scopeType?: string
  status?: string
  parentId?: string
  keyword?: string
}

export interface MeetingRoomCategoryVO {
  id: string
  companyId?: string | null
  scopeType?: string | null
  categoryCode?: string | null
  categoryName?: string | null
  parentId?: string | null
  categoryLevel?: number | null
  description?: string | null
  status?: string | null
  sortOrder?: number | null
  createdAt?: string | null
  updatedAt?: string | null
  children?: MeetingRoomCategoryVO[]
}

export interface MeetingRoomCategoryUpsertPayload {
  scopeType: RoomScopeType
  companyId?: string | null
  categoryCode: string
  categoryName: string
  parentId?: string | null
  description?: string | null
  sortOrder?: number | null
}

export interface MeetingRoomConfigStatusPayload {
  companyId: string
  targetStatus: RoomConfigStatus
  reason?: string | null
}

export interface MeetingRoomCategoryRelQuery {
  companyId?: string
  pageNum: number
  pageSize: number
  roomId?: string
  categoryId?: string
}

export interface MeetingRoomCategoryRelVO {
  id: string
  roomId?: string | null
  categoryId?: string | null
  createdAt?: string | null
}

export interface MeetingRoomCategoryRelPayload {
  companyId: string
  roomId: string
  categoryId: string
}

export function categoryStatusTagType(value?: string | null): TagType {
  return roomConfigStatusTagType(value)
}
