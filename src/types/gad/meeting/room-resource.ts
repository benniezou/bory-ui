import type { RoomConfigStatus, RoomResourceRole } from '@/types/gad/meeting/room'
import type { TagType } from '@/utils/gad/common/display'

export type { RoomConfigStatus, RoomResourceRole }
export {
  ROOM_CONFIG_STATUS_OPTIONS,
  ROOM_FLAG_OPTIONS,
  ROOM_RESOURCE_ROLE_OPTIONS,
  roomConfigStatusLabel,
  roomConfigStatusTagType,
  roomFlagLabel,
  roomResourceRoleLabel
} from '@/types/gad/meeting/room'

export interface RoomResourceQuery {
  companyId?: string
  pageNum: number
  pageSize: number
  roomId?: string
  resourceId?: string
  resourceRole?: string
  status?: string
  keyword?: string
}

export interface RoomResourceVO {
  id: string
  companyId?: string | null
  roomId?: string | null
  resourceId?: string | null
  resourceRole?: string | null
  quantity?: string | number | null
  isRequired?: number | boolean | null
  isPermanent?: number | boolean | null
  validFrom?: string | null
  validTo?: string | null
  status?: string | null
  remark?: string | null
  createdAt?: string | null
}

export interface RoomResourceUpsertPayload {
  companyId: string
  roomId: string
  resourceId: string
  resourceRole: RoomResourceRole
  quantity: number
  isRequired?: number
  isPermanent?: number
  validFrom?: string | null
  validTo?: string | null
  remark?: string | null
}

export interface RoomResourceStatusPayload {
  companyId: string
  targetStatus: RoomConfigStatus
  reason?: string | null
}

export function roomResourceRoleTagType(value?: string | null): TagType {
  switch (value) {
    case 'PROJECTOR':
      return 'success'
    case 'DISPLAY':
      return 'info'
    case 'VIDEO':
      return 'danger'
    case 'AUDIO':
      return 'warning'
    case 'MICROPHONE':
      return 'success'
    case 'COMPUTER':
      return 'info'
    default:
      return 'info'
  }
}

export function roomResourceFlagYes(value?: number | boolean | null): boolean {
  return value === 1 || value === true
}
