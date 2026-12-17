import type { TagType } from '@/utils/gad/common/display'

export type MeetingExceptionStatus = 'OPEN' | 'PROCESSING' | 'RESOLVED' | 'CLOSED'
export type MeetingExceptionSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
export type MeetingExceptionType =
  | 'ROOM'
  | 'EQUIPMENT'
  | 'ATTENDEE'
  | 'NETWORK'
  | 'SERVICE'
  | 'SAFETY'
  | 'OTHER'

export interface MeetingExceptionQuery {
  companyId: string
  meetingId?: string
  status?: string
  severity?: string
  exceptionType?: string
  assignedTo?: string
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface MeetingExceptionVO {
  id: string
  companyId?: string | null
  exceptionNo?: string | null
  meetingId?: string | null
  exceptionType?: string | null
  severity?: string | null
  description?: string | null
  occurredAt?: string | null
  reportedBy?: string | null
  assignedTo?: string | null
  status?: string | null
  resolution?: string | null
  resolvedBy?: string | null
  resolvedAt?: string | null
  verifiedBy?: string | null
  verifiedAt?: string | null
  createdAt?: string | null
}

export interface MeetingExceptionUpsertPayload {
  companyId: string | number
  meetingId?: string
  exceptionType: string
  severity?: string
  description: string
  occurredAt?: string
  reportedBy?: string
  assignedTo?: string
}

export interface MeetingExceptionActionPayload {
  companyId: string | number
  assignedTo?: string
  resolution?: string
  reason?: string
}

export const MEETING_EXCEPTION_STATUS_OPTIONS: Array<{ value: MeetingExceptionStatus; label: string }> = [
  { value: 'OPEN', label: 'OPEN（待处理）' },
  { value: 'PROCESSING', label: 'PROCESSING（处理中）' },
  { value: 'RESOLVED', label: 'RESOLVED（已解决）' },
  { value: 'CLOSED', label: 'CLOSED（已关闭）' }
]

export const MEETING_EXCEPTION_SEVERITY_OPTIONS: Array<{
  value: MeetingExceptionSeverity
  label: string
}> = [
  { value: 'LOW', label: 'LOW（低）' },
  { value: 'MEDIUM', label: 'MEDIUM（中）' },
  { value: 'HIGH', label: 'HIGH（高）' },
  { value: 'CRITICAL', label: 'CRITICAL（紧急）' }
]

export const MEETING_EXCEPTION_TYPE_OPTIONS: Array<{ value: MeetingExceptionType; label: string }> = [
  { value: 'ROOM', label: 'ROOM（场地）' },
  { value: 'EQUIPMENT', label: 'EQUIPMENT（设备）' },
  { value: 'ATTENDEE', label: 'ATTENDEE（参会人员）' },
  { value: 'NETWORK', label: 'NETWORK（网络）' },
  { value: 'SERVICE', label: 'SERVICE（服务）' },
  { value: 'SAFETY', label: 'SAFETY（安全）' },
  { value: 'OTHER', label: 'OTHER（其他）' }
]

export const MEETING_EXCEPTION_DESCRIPTION_MAX_LEN = 2000
export const MEETING_EXCEPTION_RESOLUTION_MAX_LEN = 2000
export const MEETING_EXCEPTION_REASON_MAX_LEN = 1000

export function meetingExceptionStatusLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'OPEN') return '待处理'
  if (value === 'PROCESSING') return '处理中'
  if (value === 'RESOLVED') return '已解决'
  if (value === 'CLOSED') return '已关闭'
  return value
}

export function meetingExceptionStatusTagType(value?: string | null): TagType {
  if (value === 'OPEN') return 'danger'
  if (value === 'PROCESSING') return 'warning'
  if (value === 'RESOLVED') return 'success'
  if (value === 'CLOSED') return 'info'
  return 'info'
}

export function meetingExceptionSeverityLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'LOW') return '低'
  if (value === 'MEDIUM') return '中'
  if (value === 'HIGH') return '高'
  if (value === 'CRITICAL') return '紧急'
  return value
}

export function meetingExceptionSeverityTagType(value?: string | null): TagType {
  if (value === 'LOW') return 'info'
  if (value === 'MEDIUM') return 'warning'
  if (value === 'HIGH') return 'danger'
  if (value === 'CRITICAL') return 'danger'
  return 'info'
}

export function meetingExceptionTypeLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'ROOM') return '场地'
  if (value === 'EQUIPMENT') return '设备'
  if (value === 'ATTENDEE') return '参会人员'
  if (value === 'NETWORK') return '网络'
  if (value === 'SERVICE') return '服务'
  if (value === 'SAFETY') return '安全'
  if (value === 'OTHER') return '其他'
  return value
}

export function isExceptionEditable(status?: string | null): boolean {
  return status === 'OPEN' || status === 'PROCESSING'
}

export function canAssignException(status?: string | null): boolean {
  return status === 'OPEN' || status === 'PROCESSING'
}

export function canResolveException(status?: string | null): boolean {
  return status === 'PROCESSING'
}

export function canVerifyException(status?: string | null): boolean {
  return status === 'RESOLVED'
}
