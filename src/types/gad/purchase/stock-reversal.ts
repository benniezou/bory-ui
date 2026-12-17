import type { TagType } from '@/utils/gad/common/display'

export type Id = string

export type StockReversalStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'POSTED' | 'CANCELLED'

export type StockReversalReviewResult = 'APPROVED' | 'REJECTED'

export type StockReversalType = 'FULL' | 'PARTIAL'

export type StockReversalActionCode = 'VIEW' | 'SUBMIT' | 'CONFIRM' | 'REJECT' | 'POST' | 'CANCEL'

export interface StockReversalVO {
  id: Id
  companyId: Id
  reversalNo: string
  originalType?: string
  originalBusinessId?: Id | null
  originalLineId?: Id | null
  originalTransactionId?: Id
  reversalReason?: string
  reversalType?: StockReversalType
  reversalQty?: string
  status: StockReversalStatus
  applicantId?: Id
  reviewerId?: Id | null
  reviewedAt?: string | null
  reviewResult?: StockReversalReviewResult | string | null
  postedAt?: string | null
  reversalTransactionId?: Id | null
  createdAt?: string
  availableActions?: StockReversalActionCode[]
}

export interface StockReversalQuery {
  companyId?: Id
  status?: StockReversalStatus
  originalType?: string
  keyword?: string
  pageNum?: number
  pageSize?: number
}

export interface StockReversalUpsertPayload {
  companyId: Id
  originalTransactionId: Id
  reversalQty: string | null
  reversalReason: string
}

export const STOCK_REVERSAL_STATUS_LABELS: Record<StockReversalStatus, string> = {
  DRAFT: '草稿',
  SUBMITTED: '已提交',
  APPROVED: '已审批',
  REJECTED: '已驳回',
  POSTED: '已过账',
  CANCELLED: '已取消'
}

export const STOCK_REVERSAL_STATUS_OPTIONS: Array<{ value: StockReversalStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'SUBMITTED', label: '已提交' },
  { value: 'APPROVED', label: '已审批' },
  { value: 'REJECTED', label: '已驳回' },
  { value: 'POSTED', label: '已过账' },
  { value: 'CANCELLED', label: '已取消' }
]

export const STOCK_REVERSAL_TYPE_LABELS: Record<StockReversalType, string> = {
  FULL: '整笔冲销',
  PARTIAL: '部分冲销'
}

export const STOCK_REVERSAL_TYPE_OPTIONS: Array<{ value: StockReversalType; label: string }> = [
  { value: 'FULL', label: '整笔冲销' },
  { value: 'PARTIAL', label: '部分冲销' }
]

export function stockReversalStatusLabel(status?: string | null): string {
  if (!status) return '—'
  return STOCK_REVERSAL_STATUS_LABELS[status as StockReversalStatus] ?? status
}

export function stockReversalStatusTagType(status?: string | null): TagType {
  if (status === 'POSTED') return 'success'
  if (status === 'APPROVED' || status === 'SUBMITTED') return 'warning'
  if (status === 'REJECTED' || status === 'CANCELLED') return 'danger'
  return 'info'
}

export function stockReversalTypeLabel(type?: string | null): string {
  if (!type) return '—'
  return STOCK_REVERSAL_TYPE_LABELS[type as StockReversalType] ?? type
}
