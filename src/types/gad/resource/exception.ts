import type { TagType } from '@/utils/gad/common/display'

export type ResourceExceptionType =
  | 'DAMAGE'
  | 'LOSS'
  | 'FAULT'
  | 'LOCATION'
  | 'OWNERSHIP'
  | 'OVERDUE'
  | 'OTHER'

export type ResourceExceptionSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
export type ResourceExceptionStatus = 'OPEN' | 'ASSIGNED' | 'PROCESSING' | 'RESOLVED' | 'CLOSED'

export interface ResourceExceptionQuery {
  companyId: string
  resourceId?: string
  status?: ResourceExceptionStatus | ''
  exceptionType?: ResourceExceptionType | ''
  severity?: ResourceExceptionSeverity | ''
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface ResourceExceptionVO {
  id: string
  companyId: string
  exceptionNo: string
  resourceId: string
  exceptionType: string
  severity: string
  description: string | null
  occurredAt: string | null
  reportedBy: string | null
  status: string
  assignedTo: string | null
  resolution: string | null
  resolvedBy: string | null
  resolvedAt: string | null
  verifiedBy: string | null
  verifiedAt: string | null
  createdAt: string | null
}

export interface ResourceExceptionUpsertPayload {
  companyId: string
  resourceId: string
  exceptionType: ResourceExceptionType
  severity?: ResourceExceptionSeverity | null
  description: string
  occurredAt?: string | null
}

export interface ResourceExceptionAssignPayload {
  assignedTo: string
}

export interface ResourceExceptionResolvePayload {
  resolution: string
}

export const EXCEPTION_TYPE_OPTIONS: Array<{ value: ResourceExceptionType; label: string }> = [
  { value: 'DAMAGE', label: '损坏' },
  { value: 'LOSS', label: '遗失' },
  { value: 'FAULT', label: '故障' },
  { value: 'LOCATION', label: '位置异常' },
  { value: 'OWNERSHIP', label: '归属异常' },
  { value: 'OVERDUE', label: '超期' },
  { value: 'OTHER', label: '其他' }
]

export const EXCEPTION_SEVERITY_OPTIONS: Array<{ value: ResourceExceptionSeverity; label: string }> = [
  { value: 'LOW', label: '低' },
  { value: 'MEDIUM', label: '中' },
  { value: 'HIGH', label: '高' },
  { value: 'CRITICAL', label: '紧急' }
]

export const EXCEPTION_STATUS_OPTIONS: Array<{ value: ResourceExceptionStatus; label: string }> = [
  { value: 'OPEN', label: '待处理' },
  { value: 'ASSIGNED', label: '已分配' },
  { value: 'PROCESSING', label: '处理中' },
  { value: 'RESOLVED', label: '已解决' },
  { value: 'CLOSED', label: '已关闭' }
]

const EXCEPTION_TYPE_LABELS: Record<string, string> = {
  DAMAGE: '损坏',
  LOSS: '遗失',
  FAULT: '故障',
  LOCATION: '位置异常',
  OWNERSHIP: '归属异常',
  OVERDUE: '超期',
  OTHER: '其他'
}

const EXCEPTION_SEVERITY_LABELS: Record<string, string> = {
  LOW: '低',
  MEDIUM: '中',
  HIGH: '高',
  CRITICAL: '紧急'
}

const EXCEPTION_STATUS_LABELS: Record<string, string> = {
  OPEN: '待处理',
  ASSIGNED: '已分配',
  PROCESSING: '处理中',
  RESOLVED: '已解决',
  CLOSED: '已关闭'
}

export function exceptionTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return EXCEPTION_TYPE_LABELS[value] ?? value
}

export function exceptionSeverityLabel(value?: string | null): string {
  if (!value) return '—'
  return EXCEPTION_SEVERITY_LABELS[value] ?? value
}

export function exceptionSeverityTagType(value?: string | null): TagType {
  if (value === 'CRITICAL' || value === 'HIGH') return 'danger'
  if (value === 'MEDIUM') return 'warning'
  return 'info'
}

export function exceptionStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return EXCEPTION_STATUS_LABELS[value] ?? value
}

export function exceptionStatusTagType(value?: string | null): TagType {
  if (value === 'OPEN') return 'warning'
  if (value === 'ASSIGNED' || value === 'PROCESSING') return 'success'
  if (value === 'RESOLVED') return 'success'
  if (value === 'CLOSED') return 'info'
  return 'info'
}
