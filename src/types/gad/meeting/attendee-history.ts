import type { TagType } from '@/utils/gad/common/display'

export type AttendeeHistoryChangeType = 'ADD' | 'REMOVE' | 'ROLE_CHANGE' | 'STATUS_CHANGE'

export interface AttendeeHistoryQuery {
  companyId: string
  meetingId?: string
  attendeeId?: string
  changeType?: string
}

export interface AttendeeHistoryVO {
  id: string
  meetingId?: string | null
  attendeeId?: string | null
  changeType?: string | null
  beforeSnapshot?: string | null
  afterSnapshot?: string | null
  changeReason?: string | null
  operatorId?: string | null
  operatedAt?: string | null
  createdAt?: string | null
}

export const ATTENDEE_HISTORY_CHANGE_TYPE_OPTIONS: Array<{
  value: AttendeeHistoryChangeType
  label: string
}> = [
  { value: 'ADD', label: 'ADD（新增参会人员）' },
  { value: 'REMOVE', label: 'REMOVE（移除参会人员）' },
  { value: 'ROLE_CHANGE', label: 'ROLE_CHANGE（角色变更）' },
  { value: 'STATUS_CHANGE', label: 'STATUS_CHANGE（状态变更）' }
]

export function attendeeHistoryChangeTypeLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'ADD') return '新增参会人员'
  if (value === 'REMOVE') return '移除参会人员'
  if (value === 'ROLE_CHANGE') return '角色变更'
  if (value === 'STATUS_CHANGE') return '状态变更'
  return value
}

export function attendeeHistoryChangeTypeTagType(value?: string | null): TagType {
  if (value === 'ADD') return 'success'
  if (value === 'REMOVE') return 'danger'
  if (value === 'ROLE_CHANGE') return 'warning'
  return 'info'
}

export function formatAttendeeSnapshot(value?: string | null): string {
  if (!value) return '—'
  const text = value.trim()
  if (text === '') return '—'
  if (text.startsWith('{') || text.startsWith('[')) {
    try {
      return JSON.stringify(JSON.parse(text), null, 2)
    } catch {
      return text
    }
  }
  return text
}
