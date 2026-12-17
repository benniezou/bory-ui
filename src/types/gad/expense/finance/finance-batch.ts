import type { TagType } from '@/utils/gad/common/display'

export type FinanceBatchStatus =
  | 'CREATED'
  | 'VALIDATING'
  | 'READY'
  | 'SENDING'
  | 'SUCCESS'
  | 'PARTIAL_FAILED'
  | 'FAILED'
  | 'CANCELLED'

export interface ExpenseFinanceBatchQuery {
  companyId?: string | number | null
  keyword?: string
  batchStatus?: string
  accountingPeriod?: string
  currencyCode?: string
  batchDateFrom?: string | null
  batchDateTo?: string | null
  pageNum: number
  pageSize: number
}

export interface ExpenseFinanceBatchVO {
  id: string
  companyId: string | null
  batchNo: string | null
  batchDate: string | null
  accountingPeriod: string | null
  currencyCode: string | null
  documentCount: number | null
  totalNetAmount: string | null
  totalTaxAmount: string | null
  totalGrossAmount: string | null
  batchStatus: string | null
  externalBatchId: string | null
  externalResult: string | null
  sentAt: string | null
  completedAt: string | null
  errorMessage: string | null
  createdBy: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface ExpenseFinanceBatchUpsertPayload {
  companyId?: string | number | null
  batchDate: string
  accountingPeriod: string
  currencyCode: string
  totalNetAmount: string
  totalTaxAmount: string
  totalGrossAmount: string
  reason?: string | null
}

export interface ExpenseFinanceBatchActionPayload {
  companyId?: string | number | null
  reason?: string | null
}

export interface ExpenseFinanceBatchResultPayload {
  companyId?: string | number | null
  batchStatus: 'SUCCESS' | 'PARTIAL_FAILED' | 'FAILED'
  externalBatchId?: string | null
  externalResult?: string | null
  errorMessage?: string | null
  completedAt?: string | null
  reason?: string | null
}

export const FINANCE_BATCH_STATUS_OPTIONS: Array<{ value: FinanceBatchStatus; label: string }> = [
  { value: 'CREATED', label: '已创建' },
  { value: 'VALIDATING', label: '校验中' },
  { value: 'READY', label: '待发送' },
  { value: 'SENDING', label: '发送中' },
  { value: 'SUCCESS', label: '成功' },
  { value: 'PARTIAL_FAILED', label: '部分失败' },
  { value: 'FAILED', label: '失败' },
  { value: 'CANCELLED', label: '已取消' }
]

export const FINANCE_BATCH_RESULT_OPTIONS: Array<{
  value: 'SUCCESS' | 'PARTIAL_FAILED' | 'FAILED'
  label: string
}> = [
  { value: 'SUCCESS', label: '成功' },
  { value: 'PARTIAL_FAILED', label: '部分失败' },
  { value: 'FAILED', label: '失败' }
]

export const FINANCE_BATCH_LINE_MUTABLE_STATUSES: string[] = ['CREATED', 'VALIDATING', 'READY']
export const FINANCE_BATCH_SENDABLE_STATUSES: string[] = ['READY', 'FAILED', 'PARTIAL_FAILED']

export function financeBatchStatusLabel(value?: string | null): string {
  const normalized = (value ?? '').trim().toUpperCase()
  const matched = FINANCE_BATCH_STATUS_OPTIONS.find(
    (item: { value: FinanceBatchStatus; label: string }) => item.value === normalized
  )
  return matched ? matched.label : normalized || '—'
}

export function financeBatchStatusTagType(value?: string | null): TagType {
  const normalized = (value ?? '').trim().toUpperCase()
  if (normalized === 'SUCCESS') return 'success'
  if (normalized === 'PARTIAL_FAILED') return 'warning'
  if (normalized === 'FAILED') return 'danger'
  if (normalized === 'READY' || normalized === 'SENDING') return 'warning'
  return 'info'
}

export function isFinanceBatchEditable(status?: string | null): boolean {
  return (status ?? '').trim().toUpperCase() === 'CREATED'
}

export function isFinanceBatchLineMutable(status?: string | null): boolean {
  return FINANCE_BATCH_LINE_MUTABLE_STATUSES.includes((status ?? '').trim().toUpperCase())
}

export function isFinanceBatchSendable(status?: string | null): boolean {
  return FINANCE_BATCH_SENDABLE_STATUSES.includes((status ?? '').trim().toUpperCase())
}

export function isFinanceBatchCancelable(status?: string | null): boolean {
  return isFinanceBatchLineMutable(status)
}

export function isFinanceBatchResultWritable(status?: string | null): boolean {
  return (status ?? '').trim().toUpperCase() === 'SENDING'
}

export function isFinanceBatchValidatable(status?: string | null): boolean {
  const normalized = (status ?? '').trim().toUpperCase()
  return normalized === 'CREATED' || normalized === 'VALIDATING'
}
