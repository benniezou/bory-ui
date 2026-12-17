import type { TagType } from '@/utils/gad/common/display'

export type Id = string | number

export type MeetingServiceExecutionAcceptanceStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED'

export type MeetingServiceExecutionDecision = 'ACCEPTED' | 'REJECTED'

export interface MeetingServiceExecutionQuery {
  companyId: string
  requestId?: string
  executionNo?: string
  executorId?: string
  acceptanceStatus?: MeetingServiceExecutionAcceptanceStatus
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface MeetingServiceExecutionVO {
  id: string
  requestId?: string | null
  executionNo?: string | null
  executorId?: string | null
  startedAt?: string | null
  completedAt?: string | null
  executionResult?: string | null
  acceptanceStatus?: MeetingServiceExecutionAcceptanceStatus | string | null
  acceptedBy?: string | null
  acceptedAt?: string | null
  actualCost?: string | null
  currencyCode?: string | null
  createdAt?: string | null
}

export interface MeetingServiceExecutionCreatePayload {
  companyId: string
  requestId: string
  executorId?: string
  startedAt?: string
}

export interface MeetingServiceExecutionCompletePayload {
  companyId: string
  completedAt?: string
  executionResult: string
  actualCost?: number
  currencyCode?: string
}

export interface MeetingServiceExecutionAcceptPayload {
  companyId: string
  acceptanceStatus: MeetingServiceExecutionDecision
  reason?: string
}

export const MEETING_SERVICE_EXECUTION_ACCEPTANCE_STATUS_OPTIONS: ReadonlyArray<{
  value: MeetingServiceExecutionAcceptanceStatus
  label: string
}> = [
  { value: 'PENDING', label: '待验收' },
  { value: 'ACCEPTED', label: '验收通过' },
  { value: 'REJECTED', label: '验收驳回' }
]

export const MEETING_SERVICE_EXECUTION_DECISION_OPTIONS: ReadonlyArray<{
  value: MeetingServiceExecutionDecision
  label: string
}> = [
  { value: 'ACCEPTED', label: '验收通过' },
  { value: 'REJECTED', label: '验收驳回' }
]

export const SERVICE_EXECUTION_RESULT_MAX_LEN = 2000
export const SERVICE_EXECUTION_REASON_MAX_LEN = 1000
export const SERVICE_EXECUTION_CURRENCY_MAX_LEN = 8

export function serviceExecutionAcceptanceStatusLabel(status?: string | null): string {
  if (status === 'PENDING') return '待验收'
  if (status === 'ACCEPTED') return '验收通过'
  if (status === 'REJECTED') return '验收驳回'
  return status ? String(status) : '—'
}

export function serviceExecutionAcceptanceStatusTagType(status?: string | null): TagType {
  if (status === 'ACCEPTED') return 'success'
  if (status === 'REJECTED') return 'danger'
  if (status === 'PENDING') return 'warning'
  return 'info'
}

export function serviceExecutionDecisionLabel(decision?: string | null): string {
  if (decision === 'ACCEPTED') return '验收通过'
  if (decision === 'REJECTED') return '验收驳回'
  return decision ? String(decision) : '—'
}

export function canCompleteExecution(execution: {
  acceptanceStatus?: string | null
  completedAt?: string | null
}): boolean {
  return execution.acceptanceStatus === 'PENDING' && !execution.completedAt
}

export function canAcceptExecution(execution: {
  acceptanceStatus?: string | null
  completedAt?: string | null
}): boolean {
  return execution.acceptanceStatus === 'PENDING' && !!execution.completedAt
}
