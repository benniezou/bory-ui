import type { TagType } from '@/utils/gad/common/display'

export type ExceptionType =
  | 'DUPLICATE'
  | 'BUDGET'
  | 'INVOICE'
  | 'FINANCE'
  | 'ALLOCATION'
  | 'DATA'
  | 'OTHER'

export type ExceptionSeverity = 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL'

export type ExceptionBusinessType = 'EXPENSE' | 'BUDGET' | 'ALLOCATION' | 'FINANCE' | 'OTHER'

export type ExceptionStatus = 'OPEN' | 'PROCESSING' | 'RESOLVED' | 'IGNORED' | 'CLOSED'

export type ExceptionResolveTarget = 'RESOLVED' | 'IGNORED'

export interface ExpenseExceptionQuery {
  companyId?: string | number | null
  keyword?: string
  exceptionType?: string
  severity?: string
  businessType?: string
  exceptionStatus?: string
  assignedEmployeeId?: string | number | null
  pageNum: number
  pageSize: number
}

export interface ExpenseExceptionVO {
  id: string
  companyId: string | null
  exceptionNo: string | null
  exceptionType: string | null
  severity: string | null
  businessType: string | null
  businessId: string | null
  exceptionDescription: string | null
  exceptionStatus: string | null
  assignedEmployeeId: string | null
  resolution: string | null
  resolvedBy: string | null
  resolvedAt: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface ExpenseExceptionCreatePayload {
  companyId?: string | number | null
  exceptionType: ExceptionType
  severity?: string | null
  businessType: ExceptionBusinessType
  businessId?: string | number | null
  exceptionDescription: string
  assignedEmployeeId?: string | number | null
  reason?: string | null
}

export interface ExpenseExceptionHandlePayload {
  companyId?: string | number | null
  assignedEmployeeId?: string | number | null
  reason?: string | null
}

export interface ExpenseExceptionResolvePayload {
  companyId?: string | number | null
  exceptionStatus: ExceptionResolveTarget
  resolution: string
  reason?: string | null
}

export interface ExpenseExceptionActionPayload {
  companyId?: string | number | null
  reason?: string | null
}

export const EXCEPTION_TYPE_OPTIONS: Array<{ value: ExceptionType; label: string }> = [
  { value: 'DUPLICATE', label: '重复单据' },
  { value: 'BUDGET', label: '预算异常' },
  { value: 'INVOICE', label: '发票异常' },
  { value: 'FINANCE', label: '财务异常' },
  { value: 'ALLOCATION', label: '分摊异常' },
  { value: 'DATA', label: '数据异常' },
  { value: 'OTHER', label: '其他' }
]

export const EXCEPTION_SEVERITY_OPTIONS: Array<{ value: ExceptionSeverity; label: string }> = [
  { value: 'LOW', label: '低' },
  { value: 'NORMAL', label: '普通' },
  { value: 'HIGH', label: '高' },
  { value: 'CRITICAL', label: '紧急' }
]

export const EXCEPTION_BUSINESS_TYPE_OPTIONS: Array<{
  value: ExceptionBusinessType
  label: string
}> = [
  { value: 'EXPENSE', label: '行政费用单' },
  { value: 'BUDGET', label: '行政费用预算' },
  { value: 'ALLOCATION', label: '费用分摊' },
  { value: 'FINANCE', label: '财务交接' },
  { value: 'OTHER', label: '其他' }
]

export const EXCEPTION_STATUS_OPTIONS: Array<{ value: ExceptionStatus; label: string }> = [
  { value: 'OPEN', label: '待处理' },
  { value: 'PROCESSING', label: '处理中' },
  { value: 'RESOLVED', label: '已解决' },
  { value: 'IGNORED', label: '已忽略' },
  { value: 'CLOSED', label: '已关闭' }
]

export const EXCEPTION_RESOLVE_TARGET_OPTIONS: Array<{
  value: ExceptionResolveTarget
  label: string
}> = [
  { value: 'RESOLVED', label: '已解决' },
  { value: 'IGNORED', label: '已忽略' }
]

export function exceptionTypeLabel(value?: string | null): string {
  const normalized = (value ?? '').trim().toUpperCase()
  const matched = EXCEPTION_TYPE_OPTIONS.find(
    (item: { value: ExceptionType; label: string }) => item.value === normalized
  )
  return matched ? matched.label : normalized || '—'
}

export function exceptionSeverityLabel(value?: string | null): string {
  const normalized = (value ?? '').trim().toUpperCase()
  const matched = EXCEPTION_SEVERITY_OPTIONS.find(
    (item: { value: ExceptionSeverity; label: string }) => item.value === normalized
  )
  return matched ? matched.label : normalized || '—'
}

export function exceptionSeverityTagType(value?: string | null): TagType {
  const normalized = (value ?? '').trim().toUpperCase()
  if (normalized === 'CRITICAL') return 'danger'
  if (normalized === 'HIGH') return 'warning'
  if (normalized === 'LOW') return 'info'
  return 'info'
}

export function exceptionBusinessTypeLabel(value?: string | null): string {
  const normalized = (value ?? '').trim().toUpperCase()
  const matched = EXCEPTION_BUSINESS_TYPE_OPTIONS.find(
    (item: { value: ExceptionBusinessType; label: string }) => item.value === normalized
  )
  return matched ? matched.label : normalized || '—'
}

export function exceptionStatusLabel(value?: string | null): string {
  const normalized = (value ?? '').trim().toUpperCase()
  const matched = EXCEPTION_STATUS_OPTIONS.find(
    (item: { value: ExceptionStatus; label: string }) => item.value === normalized
  )
  return matched ? matched.label : normalized || '—'
}

export function exceptionStatusTagType(value?: string | null): TagType {
  const normalized = (value ?? '').trim().toUpperCase()
  if (normalized === 'RESOLVED') return 'success'
  if (normalized === 'PROCESSING') return 'warning'
  if (normalized === 'IGNORED' || normalized === 'CLOSED') return 'info'
  return 'danger'
}

export function isExceptionHandleable(status?: string | null): boolean {
  return (status ?? '').trim().toUpperCase() === 'OPEN'
}

export function isExceptionResolvable(status?: string | null): boolean {
  return (status ?? '').trim().toUpperCase() === 'PROCESSING'
}

export function isExceptionClosable(status?: string | null): boolean {
  return (status ?? '').trim().toUpperCase() === 'RESOLVED'
}
