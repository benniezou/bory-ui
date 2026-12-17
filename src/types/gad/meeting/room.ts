import type { TagType } from '@/utils/gad/common/display'

export type RoomType = 'STANDARD' | 'TRAINING' | 'BOARDROOM' | 'VIDEO' | 'MULTIFUNCTION' | 'OTHER'
export type RoomLayoutType = 'THEATER' | 'CLASSROOM' | 'U_SHAPE' | 'BOARDROOM' | 'ROUND' | 'OTHER'
export type RoomOpenStatus = 'OPEN' | 'CLOSED'
export type RoomStatus = 'AVAILABLE' | 'MAINTENANCE' | 'SUSPENDED' | 'CLOSED'
export type RoomConfigStatus = 'ACTIVE' | 'DISABLED'
export type RoomScopeType = 'GROUP' | 'COMPANY'
export type RoomResourceRole =
  | 'PROJECTOR'
  | 'DISPLAY'
  | 'VIDEO'
  | 'AUDIO'
  | 'MICROPHONE'
  | 'COMPUTER'
  | 'OTHER'
export type RoomCalendarType = 'OPEN' | 'CLOSED'

export interface MeetingRoomQuery {
  companyId?: string
  pageNum: number
  pageSize: number
  roomType?: string
  openStatus?: string
  roomStatus?: string
  locationId?: string
  keyword?: string
}

export interface MeetingRoomVO {
  id: string
  companyId?: string | null
  roomCode?: string | null
  roomName?: string | null
  roomType?: string | null
  locationId?: string | null
  buildingName?: string | null
  floorName?: string | null
  roomArea?: string | null
  capacity?: number | null
  maxCapacity?: number | null
  layoutType?: string | null
  openStatus?: string | null
  roomStatus?: string | null
  managerDeptId?: string | null
  managerEmployeeId?: string | null
  description?: string | null
  versionNo?: number | null
  createdBy?: string | null
  createdAt?: string | null
  updatedBy?: string | null
  updatedAt?: string | null
}

export interface MeetingRoomUpsertPayload {
  companyId: string
  roomName: string
  roomType: string
  locationId: string
  buildingName?: string | null
  floorName?: string | null
  roomArea?: string | null
  capacity?: number | null
  maxCapacity?: number | null
  layoutType?: string | null
  managerDeptId?: string | null
  managerEmployeeId?: string | null
  description?: string | null
  changeReason?: string | null
  versionNo?: number | null
}

export interface MeetingRoomStatusChangePayload {
  companyId: string
  versionNo?: number | null
  roomStatus?: string | null
  openStatus?: string | null
  reason?: string | null
  changeReason?: string | null
  sourceType?: string | null
  sourceId?: string | null
}

export interface MeetingRoomVersionVO {
  id: string
  companyId?: string | null
  roomId?: string | null
  versionNo?: number | null
  beforeSnapshot?: string | null
  afterSnapshot?: string | null
  changeReason?: string | null
  operatorId?: string | null
  operatedAt?: string | null
  createdAt?: string | null
}

export interface MeetingRoomStatusHistoryVO {
  id: string
  companyId?: string | null
  roomId?: string | null
  beforeStatus?: string | null
  afterStatus?: string | null
  reason?: string | null
  sourceType?: string | null
  sourceId?: string | null
  operatorId?: string | null
  operatedAt?: string | null
  createdAt?: string | null
}

export const ROOM_TYPE_OPTIONS: Array<{ value: RoomType; label: string }> = [
  { value: 'STANDARD', label: '标准会议室' },
  { value: 'TRAINING', label: '培训室' },
  { value: 'BOARDROOM', label: '董事会议室' },
  { value: 'VIDEO', label: '视频会议室' },
  { value: 'MULTIFUNCTION', label: '多功能厅' },
  { value: 'OTHER', label: '其他' }
]

export const ROOM_LAYOUT_TYPE_OPTIONS: Array<{ value: RoomLayoutType; label: string }> = [
  { value: 'THEATER', label: '剧院式' },
  { value: 'CLASSROOM', label: '课桌式' },
  { value: 'U_SHAPE', label: 'U 型' },
  { value: 'BOARDROOM', label: '董事会议室式' },
  { value: 'ROUND', label: '圆桌式' },
  { value: 'OTHER', label: '其他' }
]

export const ROOM_OPEN_STATUS_OPTIONS: Array<{ value: RoomOpenStatus; label: string }> = [
  { value: 'OPEN', label: '开放' },
  { value: 'CLOSED', label: '关闭' }
]

export const ROOM_STATUS_OPTIONS: Array<{ value: RoomStatus; label: string }> = [
  { value: 'AVAILABLE', label: '可用' },
  { value: 'MAINTENANCE', label: '维护中' },
  { value: 'SUSPENDED', label: '暂停使用' },
  { value: 'CLOSED', label: '已关闭' }
]

export const ROOM_CONFIG_STATUS_OPTIONS: Array<{ value: RoomConfigStatus; label: string }> = [
  { value: 'ACTIVE', label: '启用' },
  { value: 'DISABLED', label: '停用' }
]

export const ROOM_SCOPE_TYPE_OPTIONS: Array<{ value: RoomScopeType; label: string }> = [
  { value: 'GROUP', label: '集团级' },
  { value: 'COMPANY', label: '公司级' }
]

export const ROOM_RESOURCE_ROLE_OPTIONS: Array<{ value: RoomResourceRole; label: string }> = [
  { value: 'PROJECTOR', label: '投影仪' },
  { value: 'DISPLAY', label: '显示屏' },
  { value: 'VIDEO', label: '视频设备' },
  { value: 'AUDIO', label: '音响设备' },
  { value: 'MICROPHONE', label: '麦克风' },
  { value: 'COMPUTER', label: '电脑' },
  { value: 'OTHER', label: '其他' }
]

export const ROOM_CALENDAR_TYPE_OPTIONS: Array<{ value: RoomCalendarType; label: string }> = [
  { value: 'OPEN', label: '特殊开放' },
  { value: 'CLOSED', label: '特殊关闭' }
]

export const ROOM_WEEKDAY_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 1, label: '星期一' },
  { value: 2, label: '星期二' },
  { value: 3, label: '星期三' },
  { value: 4, label: '星期四' },
  { value: 5, label: '星期五' },
  { value: 6, label: '星期六' },
  { value: 7, label: '星期日' }
]

export const ROOM_FLAG_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 1, label: '是' },
  { value: 0, label: '否' }
]

export function roomTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return ROOM_TYPE_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function roomLayoutTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return ROOM_LAYOUT_TYPE_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function roomOpenStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return ROOM_OPEN_STATUS_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function roomStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return ROOM_STATUS_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function roomConfigStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return ROOM_CONFIG_STATUS_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function roomScopeTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return ROOM_SCOPE_TYPE_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function roomResourceRoleLabel(value?: string | null): string {
  if (!value) return '—'
  return ROOM_RESOURCE_ROLE_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function roomCalendarTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return ROOM_CALENDAR_TYPE_OPTIONS.find((item) => item.value === value)?.label ?? value
}

export function roomWeekdayLabel(value?: number | null): string {
  if (value === null || value === undefined) return '—'
  return ROOM_WEEKDAY_OPTIONS.find((item) => item.value === value)?.label ?? `星期${value}`
}

export function roomFlagLabel(value?: number | null): string {
  if (value === null || value === undefined) return '—'
  return value === 1 ? '是' : '否'
}

export function roomTypeTagType(value?: string | null): TagType {
  switch (value) {
    case 'STANDARD':
      return 'info'
    case 'TRAINING':
      return 'success'
    case 'BOARDROOM':
      return 'warning'
    case 'VIDEO':
      return 'danger'
    case 'MULTIFUNCTION':
      return 'success'
    default:
      return 'info'
  }
}

export function roomOpenStatusTagType(value?: string | null): TagType {
  return value === 'OPEN' ? 'success' : 'info'
}

export function roomStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'AVAILABLE':
      return 'success'
    case 'MAINTENANCE':
      return 'warning'
    case 'SUSPENDED':
      return 'danger'
    case 'CLOSED':
      return 'info'
    default:
      return 'info'
  }
}

export function roomConfigStatusTagType(value?: string | null): TagType {
  return value === 'ACTIVE' ? 'success' : 'info'
}

export function roomScopeTypeTagType(value?: string | null): TagType {
  return value === 'GROUP' ? 'warning' : 'success'
}

export function roomCalendarTypeTagType(value?: string | null): TagType {
  return value === 'OPEN' ? 'success' : 'danger'
}
