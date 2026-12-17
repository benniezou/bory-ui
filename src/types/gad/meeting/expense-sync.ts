import type { TagType } from '@/utils/gad/common/display'

export type MeetingExpenseSyncStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'REVERSED'

export interface MeetingExpenseSyncLogQuery {
  companyId: string
  expenseId?: string
  syncStatus?: string
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface MeetingExpenseSyncLogVO {
  id: string
  companyId?: string | null
  expenseId?: string | null
  syncKey?: string | null
  targetModule?: string | null
  targetRecordId?: string | null
  payloadSnapshot?: string | null
  syncStatus?: string | null
  attemptCount?: number | null
  lastAttemptAt?: string | null
  resultMessage?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface MeetingExpenseSyncCheckVO {
  expenseId?: string | null
  expenseNo?: string | null
  expenseCollectStatus?: string | null
  gad10ExpenseId?: string | null
  syncLogId?: string | null
  syncKey?: string | null
  syncStatus?: string | null
  targetRecordId?: string | null
  attemptCount?: number | null
  consistent?: boolean | null
  differences?: string[] | null
  checkedAt?: string | null
}

export interface MeetingExpenseSyncTriggerPayload {
  companyId: string | number
  expenseId: string
}

export interface MeetingExpenseSyncSuccessPayload {
  companyId: string | number
  targetRecordId: string
  resultMessage?: string
}

export interface MeetingExpenseSyncFailPayload {
  companyId: string | number
  resultMessage: string
}

export interface MeetingExpenseSyncReversePayload {
  companyId: string | number
  reason: string
}

export const MEETING_EXPENSE_SYNC_STATUS_OPTIONS: Array<{
  value: MeetingExpenseSyncStatus
  label: string
}> = [
  { value: 'PENDING', label: 'PENDING（待处理）' },
  { value: 'SUCCESS', label: 'SUCCESS（归集成功）' },
  { value: 'FAILED', label: 'FAILED（归集失败）' },
  { value: 'REVERSED', label: 'REVERSED（已冲销）' }
]

export const EXPENSE_SYNC_RESULT_MESSAGE_MAX_LEN = 2000
export const EXPENSE_SYNC_REASON_MAX_LEN = 1000

export function expenseSyncStatusLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'PENDING') return '待处理'
  if (value === 'SUCCESS') return '归集成功'
  if (value === 'FAILED') return '归集失败'
  if (value === 'REVERSED') return '已冲销'
  return value
}

export function expenseSyncStatusTagType(value?: string | null): TagType {
  if (value === 'PENDING') return 'info'
  if (value === 'SUCCESS') return 'success'
  if (value === 'FAILED') return 'danger'
  if (value === 'REVERSED') return 'warning'
  return 'info'
}

export function isSyncRetryable(status?: string | null): boolean {
  return status === 'PENDING' || status === 'FAILED'
}

export function canMarkSyncSuccess(status?: string | null): boolean {
  return status === 'PENDING' || status === 'FAILED'
}

export function canMarkSyncFail(status?: string | null): boolean {
  return status === 'PENDING' || status === 'FAILED'
}

export function canReverseSync(status?: string | null): boolean {
  return status === 'SUCCESS'
}

export function formatSyncPayloadSnapshot(value?: string | null): string {
  if (value === null || value === undefined) return '—'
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
