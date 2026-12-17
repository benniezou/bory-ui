import type { TagType } from '@/utils/gad/common/display'

export type MeetingResolutionStatus = 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE' | 'CANCELLED'
export type MeetingResolutionPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'

export interface MeetingResolutionQuery {
  companyId: string
  meetingId?: string
  status?: string
  priority?: string
  responsibleEmployeeId?: string
  responsibleDeptId?: string
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface MeetingResolutionVO {
  id: string
  companyId?: string | null
  resolutionNo?: string | null
  meetingId?: string | null
  minutesId?: string | null
  resolutionTitle?: string | null
  resolutionContent?: string | null
  responsibleEmployeeId?: string | null
  responsibleDeptId?: string | null
  plannedStartDate?: string | null
  dueDate?: string | null
  priority?: string | null
  status?: string | null
  progressPercent?: string | null
  completionNote?: string | null
  completedAt?: string | null
  confirmedBy?: string | null
  confirmedAt?: string | null
  createdBy?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface MeetingResolutionTrackingVO {
  id: string
  resolutionId?: string | null
  progressPercent?: string | null
  progressNote?: string | null
  issueDescription?: string | null
  nextAction?: string | null
  operatorId?: string | null
  operatedAt?: string | null
  createdAt?: string | null
}

export interface MeetingResolutionUpsertPayload {
  companyId: string | number
  meetingId?: string
  minutesId?: string
  resolutionTitle: string
  resolutionContent: string
  responsibleEmployeeId?: string
  responsibleDeptId?: string
  plannedStartDate?: string
  dueDate?: string
  priority?: string
}

export interface MeetingResolutionTrackPayload {
  companyId: string | number
  progressPercent: number
  progressNote: string
  issueDescription?: string
  nextAction?: string
}

export interface MeetingResolutionCompletePayload {
  companyId: string | number
  completionNote: string
}

export interface MeetingResolutionActionPayload {
  companyId: string | number
  reason?: string
}

export const MEETING_RESOLUTION_STATUS_OPTIONS: Array<{
  value: MeetingResolutionStatus
  label: string
}> = [
  { value: 'OPEN', label: 'OPEN（待处理）' },
  { value: 'IN_PROGRESS', label: 'IN_PROGRESS（进行中）' },
  { value: 'COMPLETED', label: 'COMPLETED（已完成）' },
  { value: 'OVERDUE', label: 'OVERDUE（已逾期）' },
  { value: 'CANCELLED', label: 'CANCELLED（已取消）' }
]

export const MEETING_RESOLUTION_PRIORITY_OPTIONS: Array<{
  value: MeetingResolutionPriority
  label: string
}> = [
  { value: 'LOW', label: 'LOW（低）' },
  { value: 'NORMAL', label: 'NORMAL（普通）' },
  { value: 'HIGH', label: 'HIGH（高）' },
  { value: 'URGENT', label: 'URGENT（紧急）' }
]

export const RESOLUTION_TITLE_MAX_LEN = 255
export const RESOLUTION_CONTENT_MAX_LEN = 20000
export const RESOLUTION_PROGRESS_NOTE_MAX_LEN = 2000
export const RESOLUTION_ISSUE_MAX_LEN = 2000
export const RESOLUTION_NEXT_ACTION_MAX_LEN = 2000
export const RESOLUTION_COMPLETION_NOTE_MAX_LEN = 2000
export const RESOLUTION_REASON_MAX_LEN = 1000

export function resolutionStatusLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'OPEN') return '待处理'
  if (value === 'IN_PROGRESS') return '进行中'
  if (value === 'COMPLETED') return '已完成'
  if (value === 'OVERDUE') return '已逾期'
  if (value === 'CANCELLED') return '已取消'
  return value
}

export function resolutionStatusTagType(value?: string | null): TagType {
  if (value === 'OPEN') return 'info'
  if (value === 'IN_PROGRESS') return 'warning'
  if (value === 'COMPLETED') return 'success'
  if (value === 'OVERDUE') return 'danger'
  if (value === 'CANCELLED') return 'info'
  return 'info'
}

export function resolutionPriorityLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'LOW') return '低'
  if (value === 'NORMAL') return '普通'
  if (value === 'HIGH') return '高'
  if (value === 'URGENT') return '紧急'
  return value
}

export function resolutionPriorityTagType(value?: string | null): TagType {
  if (value === 'LOW') return 'info'
  if (value === 'NORMAL') return 'info'
  if (value === 'HIGH') return 'warning'
  if (value === 'URGENT') return 'danger'
  return 'info'
}

export function formatResolutionProgress(value?: string | number | null): string {
  if (value === null || value === undefined) return '—'
  const text = String(value).trim()
  if (text === '') return '—'
  return `${text}%`
}

export function isResolutionEditable(status?: string | null): boolean {
  return status === 'OPEN' || status === 'IN_PROGRESS' || status === 'OVERDUE'
}

export function canTrackResolution(status?: string | null): boolean {
  return status === 'OPEN' || status === 'IN_PROGRESS' || status === 'OVERDUE'
}

export function canCompleteResolution(status?: string | null): boolean {
  return status === 'OPEN' || status === 'IN_PROGRESS' || status === 'OVERDUE'
}

export function canMarkOverdueResolution(status?: string | null): boolean {
  return status === 'OPEN' || status === 'IN_PROGRESS'
}

export function canCancelResolution(status?: string | null): boolean {
  return status === 'OPEN' || status === 'IN_PROGRESS' || status === 'OVERDUE'
}
