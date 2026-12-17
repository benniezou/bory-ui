import type { TagType } from '@/utils/gad/common/display'

export type ReconciliationType = 'BATCH' | 'EXPENSE' | 'PERIOD'
export type ReconciliationResult = 'MATCHED' | 'DIFFERENT' | 'MISSING' | 'ERROR'
export type ReconciliationStatus = 'OPEN' | 'CONFIRMED' | 'CLOSED'

export interface ExpenseReconciliationQuery {
  companyId?: string | number | null
  keyword?: string
  reconciliationType?: string
  reconciliationResult?: string
  reconciliationStatus?: string
  batchId?: string | number | null
  accountingPeriod?: string
  currencyCode?: string
  pageNum: number
  pageSize: number
}

export interface ExpenseReconciliationVO {
  id: string
  companyId: string | null
  reconciliationNo: string | null
  reconciliationType: string | null
  batchId: string | null
  accountingPeriod: string | null
  internalAmount: string | null
  externalAmount: string | null
  differenceAmount: string | null
  currencyCode: string | null
  reconciliationResult: string | null
  reconciliationStatus: string | null
  differenceReason: string | null
  handledBy: string | null
  handledAt: string | null
  createdAt: string | null
}

export interface ExpenseReconciliationCreatePayload {
  companyId?: string | number | null
  reconciliationType: ReconciliationType
  batchId?: string | number | null
  accountingPeriod?: string | null
  internalAmount: string
  externalAmount: string
  currencyCode: string
  reconciliationResult: ReconciliationResult
  differenceReason?: string | null
  reason?: string | null
}

export interface ExpenseReconciliationActionPayload {
  companyId?: string | number | null
  differenceReason?: string | null
  reason?: string | null
}

export const RECONCILIATION_TYPE_OPTIONS: Array<{ value: ReconciliationType; label: string }> = [
  { value: 'BATCH', label: '按交接批次' },
  { value: 'EXPENSE', label: '按费用单' },
  { value: 'PERIOD', label: '按财务期间' }
]

export const RECONCILIATION_RESULT_OPTIONS: Array<{ value: ReconciliationResult; label: string }> = [
  { value: 'MATCHED', label: '一致' },
  { value: 'DIFFERENT', label: '有差异' },
  { value: 'MISSING', label: '缺失' },
  { value: 'ERROR', label: '异常' }
]

export const RECONCILIATION_STATUS_OPTIONS: Array<{ value: ReconciliationStatus; label: string }> = [
  { value: 'OPEN', label: '待处理' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'CLOSED', label: '已关闭' }
]

export const RECONCILIATION_STATUS_TRANSITIONS: Record<
  ReconciliationStatus,
  ReconciliationStatus[]
> = {
  OPEN: ['CONFIRMED', 'CLOSED'],
  CONFIRMED: ['CLOSED'],
  CLOSED: []
}

export function reconciliationTypeLabel(value?: string | null): string {
  const normalized = (value ?? '').trim().toUpperCase()
  const matched = RECONCILIATION_TYPE_OPTIONS.find(
    (item: { value: ReconciliationType; label: string }) => item.value === normalized
  )
  return matched ? matched.label : normalized || '—'
}

export function reconciliationResultLabel(value?: string | null): string {
  const normalized = (value ?? '').trim().toUpperCase()
  const matched = RECONCILIATION_RESULT_OPTIONS.find(
    (item: { value: ReconciliationResult; label: string }) => item.value === normalized
  )
  return matched ? matched.label : normalized || '—'
}

export function reconciliationResultTagType(value?: string | null): TagType {
  const normalized = (value ?? '').trim().toUpperCase()
  if (normalized === 'MATCHED') return 'success'
  if (normalized === 'DIFFERENT') return 'warning'
  if (normalized === 'MISSING') return 'danger'
  if (normalized === 'ERROR') return 'danger'
  return 'info'
}

export function reconciliationStatusLabel(value?: string | null): string {
  const normalized = (value ?? '').trim().toUpperCase()
  const matched = RECONCILIATION_STATUS_OPTIONS.find(
    (item: { value: ReconciliationStatus; label: string }) => item.value === normalized
  )
  return matched ? matched.label : normalized || '—'
}

export function reconciliationStatusTagType(value?: string | null): TagType {
  const normalized = (value ?? '').trim().toUpperCase()
  if (normalized === 'CONFIRMED') return 'success'
  if (normalized === 'CLOSED') return 'info'
  return 'warning'
}

export function isReconciliationConfirmable(status?: string | null): boolean {
  return (status ?? '').trim().toUpperCase() === 'OPEN'
}

export function isReconciliationClosable(status?: string | null): boolean {
  const normalized = (status ?? '').trim().toUpperCase()
  return normalized === 'OPEN' || normalized === 'CONFIRMED'
}
