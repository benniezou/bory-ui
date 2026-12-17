import type { TagType } from '@/utils/gad/common/display'

export type MeetingServiceType =
  | 'EQUIPMENT'
  | 'REFRESHMENT'
  | 'CATERING'
  | 'ROOM_SETUP'
  | 'ONSITE_SUPPORT'
  | 'OTHER'

export type MeetingServiceItemType = 'RESOURCE' | 'CONSUMABLE' | 'FOOD' | 'SERVICE' | 'OTHER'

export type MeetingServiceRequestStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'CANCELLED'

export interface MeetingServiceRequestQuery {
  companyId: string
  meetingId?: string
  serviceType?: string
  status?: string
  requestedBy?: string
  assignedTo?: string
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface MeetingServiceRequestLineVO {
  id: string
  requestId?: string | null
  lineNo?: number | null
  itemType?: string | null
  resourceId?: string | null
  itemName?: string | null
  specification?: string | null
  quantity?: string | null
  unitCode?: string | null
  estimatedUnitPrice?: string | null
  actualAmount?: string | null
  remark?: string | null
  createdAt?: string | null
}

export interface MeetingServiceRequestVO {
  id: string
  companyId?: string | null
  serviceNo?: string | null
  meetingId?: string | null
  serviceType?: string | null
  requestedBy?: string | null
  requiredAt?: string | null
  serviceLocationId?: string | null
  serviceDescription?: string | null
  estimatedCost?: string | null
  currencyCode?: string | null
  status?: string | null
  assignedTo?: string | null
  confirmedBy?: string | null
  confirmedAt?: string | null
  completedAt?: string | null
  resultDescription?: string | null
  createdAt?: string | null
  updatedAt?: string | null
  lines?: MeetingServiceRequestLineVO[] | null
}

export interface MeetingServiceRequestLinePayload {
  lineNo?: number
  itemType: string
  resourceId?: string
  itemName: string
  specification?: string
  quantity?: number
  unitCode?: string
  estimatedUnitPrice?: number
  actualAmount?: number
  remark?: string
}

export interface MeetingServiceRequestUpsertPayload {
  companyId: string | number
  meetingId: string
  serviceType: string
  requestedBy?: string
  requiredAt: string
  serviceLocationId?: string
  serviceDescription?: string
  estimatedCost?: number
  currencyCode?: string
  lines?: MeetingServiceRequestLinePayload[]
}

export interface MeetingServiceRequestActionPayload {
  companyId: string | number
  reason?: string
  assignedTo?: string
  resultDescription?: string
}

export const MEETING_SERVICE_TYPE_OPTIONS: Array<{
  value: MeetingServiceType
  label: string
}> = [
  { value: 'EQUIPMENT', label: 'EQUIPMENT（设备）' },
  { value: 'REFRESHMENT', label: 'REFRESHMENT（茶歇）' },
  { value: 'CATERING', label: 'CATERING（餐饮）' },
  { value: 'ROOM_SETUP', label: 'ROOM_SETUP（会场布置）' },
  { value: 'ONSITE_SUPPORT', label: 'ONSITE_SUPPORT（现场支持）' },
  { value: 'OTHER', label: 'OTHER（其他）' }
]

export const MEETING_SERVICE_ITEM_TYPE_OPTIONS: Array<{
  value: MeetingServiceItemType
  label: string
}> = [
  { value: 'RESOURCE', label: 'RESOURCE（资源）' },
  { value: 'CONSUMABLE', label: 'CONSUMABLE（耗材）' },
  { value: 'FOOD', label: 'FOOD（食品）' },
  { value: 'SERVICE', label: 'SERVICE（服务）' },
  { value: 'OTHER', label: 'OTHER（其他）' }
]

export const MEETING_SERVICE_REQUEST_STATUS_OPTIONS: Array<{
  value: MeetingServiceRequestStatus
  label: string
}> = [
  { value: 'DRAFT', label: 'DRAFT（草稿）' },
  { value: 'SUBMITTED', label: 'SUBMITTED（已提交）' },
  { value: 'CONFIRMED', label: 'CONFIRMED（已确认）' },
  { value: 'REJECTED', label: 'REJECTED（已驳回）' },
  { value: 'PROCESSING', label: 'PROCESSING（处理中）' },
  { value: 'COMPLETED', label: 'COMPLETED（已完成）' },
  { value: 'CANCELLED', label: 'CANCELLED（已取消）' }
]

export const SERVICE_REQUEST_DESCRIPTION_MAX_LEN = 2000
export const SERVICE_REQUEST_REASON_MAX_LEN = 1000
export const SERVICE_REQUEST_RESULT_MAX_LEN = 2000
export const SERVICE_REQUEST_ITEM_NAME_MAX_LEN = 200
export const SERVICE_REQUEST_SPECIFICATION_MAX_LEN = 500
export const SERVICE_REQUEST_UNIT_CODE_MAX_LEN = 32
export const SERVICE_REQUEST_LINE_REMARK_MAX_LEN = 500
export const SERVICE_REQUEST_CURRENCY_MAX_LEN = 8

export function serviceTypeLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'EQUIPMENT') return '设备'
  if (value === 'REFRESHMENT') return '茶歇'
  if (value === 'CATERING') return '餐饮'
  if (value === 'ROOM_SETUP') return '会场布置'
  if (value === 'ONSITE_SUPPORT') return '现场支持'
  if (value === 'OTHER') return '其他'
  return value
}

export function serviceItemTypeLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'RESOURCE') return '资源'
  if (value === 'CONSUMABLE') return '耗材'
  if (value === 'FOOD') return '食品'
  if (value === 'SERVICE') return '服务'
  if (value === 'OTHER') return '其他'
  return value
}

export function serviceRequestStatusLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'DRAFT') return '草稿'
  if (value === 'SUBMITTED') return '已提交'
  if (value === 'CONFIRMED') return '已确认'
  if (value === 'REJECTED') return '已驳回'
  if (value === 'PROCESSING') return '处理中'
  if (value === 'COMPLETED') return '已完成'
  if (value === 'CANCELLED') return '已取消'
  return value
}

export function serviceRequestStatusTagType(value?: string | null): TagType {
  if (value === 'DRAFT') return 'info'
  if (value === 'SUBMITTED') return 'warning'
  if (value === 'CONFIRMED') return 'success'
  if (value === 'REJECTED') return 'danger'
  if (value === 'PROCESSING') return 'warning'
  if (value === 'COMPLETED') return 'success'
  if (value === 'CANCELLED') return 'info'
  return 'info'
}

export function isServiceRequestEditable(status?: string | null): boolean {
  return status === 'DRAFT'
}

export function canSubmitServiceRequest(status?: string | null): boolean {
  return status === 'DRAFT'
}

export function canConfirmServiceRequest(status?: string | null): boolean {
  return status === 'SUBMITTED'
}

export function canRejectServiceRequest(status?: string | null): boolean {
  return status === 'SUBMITTED'
}

export function canAssignServiceRequest(status?: string | null): boolean {
  return status === 'CONFIRMED' || status === 'REJECTED' || status === 'PROCESSING'
}

export function canProcessServiceRequest(status?: string | null): boolean {
  return status === 'CONFIRMED' || status === 'REJECTED'
}

export function canCompleteServiceRequest(status?: string | null): boolean {
  return status === 'PROCESSING'
}

export function canCancelServiceRequest(status?: string | null): boolean {
  return (
    status === 'DRAFT' ||
    status === 'SUBMITTED' ||
    status === 'CONFIRMED' ||
    status === 'PROCESSING'
  )
}
