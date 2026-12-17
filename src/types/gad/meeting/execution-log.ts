import type { TagType } from '@/utils/gad/common/display'

export type ExecutionLogActionType =
  | 'START'
  | 'PAUSE'
  | 'RESUME'
  | 'END'
  | 'POSTPONE'
  | 'CANCEL'
  | 'EXTEND'
  | 'EXCEPTION'

export type MeetingStatusCode =
  | 'PLANNED'
  | 'READY'
  | 'IN_PROGRESS'
  | 'PAUSED'
  | 'COMPLETED'
  | 'POSTPONED'
  | 'CANCELLED'

export interface ExecutionLogQuery {
  companyId: string
  meetingId?: string
  actionType?: string
  operatorId?: string
  pageNum: number
  pageSize: number
}

export interface ExecutionLogVO {
  id: string
  companyId?: string | null
  meetingId?: string | null
  actionType?: string | null
  actionAt?: string | null
  beforeStatus?: string | null
  afterStatus?: string | null
  operatorId?: string | null
  reason?: string | null
  actualStartAt?: string | null
  actualEndAt?: string | null
  extensionMinutes?: number | null
  createdAt?: string | null
}

export interface MeetingExecutionActionPayload {
  companyId: string | number
  actionType?: string
  actionAt?: string
  reason?: string
  actualStartAt?: string
  actualEndAt?: string
  extensionMinutes?: number | null
}

export const EXECUTION_LOG_ACTION_TYPE_OPTIONS: Array<{
  value: ExecutionLogActionType
  label: string
}> = [
  { value: 'START', label: 'START（开始）' },
  { value: 'PAUSE', label: 'PAUSE（暂停）' },
  { value: 'RESUME', label: 'RESUME（恢复）' },
  { value: 'END', label: 'END（结束）' },
  { value: 'POSTPONE', label: 'POSTPONE（延期）' },
  { value: 'CANCEL', label: 'CANCEL（取消）' },
  { value: 'EXTEND', label: 'EXTEND（延长）' },
  { value: 'EXCEPTION', label: 'EXCEPTION（现场异常登记）' }
]

export const EXECUTION_ACTION_TYPES: ExecutionLogActionType[] = [
  'START',
  'PAUSE',
  'RESUME',
  'END',
  'POSTPONE',
  'CANCEL',
  'EXTEND',
  'EXCEPTION'
]

export const MEETING_STATUS_OPTIONS: Array<{ value: MeetingStatusCode; label: string }> = [
  { value: 'PLANNED', label: 'PLANNED（已计划）' },
  { value: 'READY', label: 'READY（已就绪）' },
  { value: 'IN_PROGRESS', label: 'IN_PROGRESS（进行中）' },
  { value: 'PAUSED', label: 'PAUSED（已暂停）' },
  { value: 'COMPLETED', label: 'COMPLETED（已完成）' },
  { value: 'POSTPONED', label: 'POSTPONED（已延期）' },
  { value: 'CANCELLED', label: 'CANCELLED（已取消）' }
]

export const EXECUTION_ACTION_REASON_MAX_LEN = 1000

export function executionActionLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'START') return '开始'
  if (value === 'PAUSE') return '暂停'
  if (value === 'RESUME') return '恢复'
  if (value === 'END') return '结束'
  if (value === 'POSTPONE') return '延期'
  if (value === 'CANCEL') return '取消'
  if (value === 'EXTEND') return '延长'
  if (value === 'EXCEPTION') return '现场异常登记'
  return value
}

export function executionActionTagType(value?: string | null): TagType {
  if (value === 'START' || value === 'RESUME') return 'success'
  if (value === 'PAUSE' || value === 'POSTPONE' || value === 'EXTEND') return 'warning'
  if (value === 'CANCEL' || value === 'EXCEPTION') return 'danger'
  if (value === 'END') return 'info'
  return 'info'
}

export function meetingStatusCodeLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'PLANNED') return '已计划'
  if (value === 'READY') return '已就绪'
  if (value === 'IN_PROGRESS') return '进行中'
  if (value === 'PAUSED') return '已暂停'
  if (value === 'COMPLETED') return '已完成'
  if (value === 'POSTPONED') return '已延期'
  if (value === 'CANCELLED') return '已取消'
  return value
}

export function executionReasonRequired(actionType?: string | null): boolean {
  return (
    actionType === 'POSTPONE' ||
    actionType === 'CANCEL' ||
    actionType === 'EXCEPTION'
  )
}

export function executionExtensionRequired(actionType?: string | null): boolean {
  return actionType === 'EXTEND'
}
