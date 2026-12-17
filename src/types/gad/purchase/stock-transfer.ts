import type { TagType } from '@/utils/gad/common/display'

export type Id = string

export type StockTransferStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'IN_TRANSIT'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REVERSED'

export type StockTransferReviewResult = 'APPROVED' | 'REJECTED'

export type StockTransferLineStatus = 'PENDING' | 'SHIPPED' | 'PARTIAL' | 'RECEIVED' | 'CANCELLED'

export type StockTransferActionCode =
  | 'VIEW'
  | 'EDIT'
  | 'SUBMIT'
  | 'CONFIRM'
  | 'REJECT'
  | 'SHIP'
  | 'RECEIVE'
  | 'CANCEL'
  | 'REMOVE'

export interface StockTransferLineVO {
  id: Id
  transferId?: Id
  lineNo?: number | null
  itemId: Id
  itemCode?: string
  itemName?: string
  lotNo?: string
  unitCode?: string
  transferQty?: string
  shippedQty?: string
  receivedQty?: string
  unitCost?: string
  lineStatus?: StockTransferLineStatus
  remark?: string
}

export interface StockTransferVO {
  id: Id
  companyId: Id
  transferNo: string
  transferDate?: string
  sourceLocationId?: Id
  targetLocationId?: Id
  applicantId?: Id
  transferReason?: string
  status: StockTransferStatus
  submittedAt?: string
  reviewerId?: Id
  reviewedAt?: string
  reviewResult?: StockTransferReviewResult | string
  reviewComment?: string
  shippedBy?: Id
  shippedAt?: string
  receivedBy?: Id
  receivedAt?: string
  remark?: string
  createdBy?: Id
  createdAt?: string
  updatedBy?: Id
  updatedAt?: string
  lines?: StockTransferLineVO[]
  availableActions?: StockTransferActionCode[]
}

export interface StockTransferQuery {
  companyId?: Id
  status?: StockTransferStatus
  sourceLocationId?: Id
  targetLocationId?: Id
  applicantId?: Id
  keyword?: string
  beginDate?: string
  endDate?: string
  pageNum?: number
  pageSize?: number
}

export interface StockTransferLineInput {
  itemId: Id
  lotNo: string | null
  transferQty: string
  remark: string | null
}

export interface StockTransferUpsertPayload {
  companyId: Id
  transferDate: string | null
  sourceLocationId: Id
  targetLocationId: Id
  applicantId: Id | null
  transferReason: string
  remark: string | null
  lines: StockTransferLineInput[]
}

export interface StockTransferReceiveItem {
  lineId: Id
  receivedQty: string
  remark: string | null
}

export interface StockTransferReceivePayload {
  items: StockTransferReceiveItem[]
}

export const STOCK_TRANSFER_STATUS_LABELS: Record<StockTransferStatus, string> = {
  DRAFT: '草稿',
  SUBMITTED: '已提交',
  APPROVED: '已审批',
  REJECTED: '已驳回',
  IN_TRANSIT: '运输中',
  COMPLETED: '已完成',
  CANCELLED: '已取消',
  REVERSED: '已冲销'
}

export const STOCK_TRANSFER_STATUS_OPTIONS: Array<{ value: StockTransferStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'SUBMITTED', label: '已提交' },
  { value: 'APPROVED', label: '已审批' },
  { value: 'REJECTED', label: '已驳回' },
  { value: 'IN_TRANSIT', label: '运输中' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'CANCELLED', label: '已取消' },
  { value: 'REVERSED', label: '已冲销' }
]

export const STOCK_TRANSFER_LINE_STATUS_LABELS: Record<StockTransferLineStatus, string> = {
  PENDING: '待发运',
  SHIPPED: '已发运',
  PARTIAL: '部分签收',
  RECEIVED: '已签收',
  CANCELLED: '已取消'
}

export const STOCK_TRANSFER_LINE_STATUS_OPTIONS: Array<{ value: StockTransferLineStatus; label: string }> = [
  { value: 'PENDING', label: '待发运' },
  { value: 'SHIPPED', label: '已发运' },
  { value: 'PARTIAL', label: '部分签收' },
  { value: 'RECEIVED', label: '已签收' },
  { value: 'CANCELLED', label: '已取消' }
]

export function stockTransferStatusLabel(status?: string | null): string {
  if (!status) return '—'
  return STOCK_TRANSFER_STATUS_LABELS[status as StockTransferStatus] ?? status
}

export function stockTransferStatusTagType(status?: string | null): TagType {
  if (status === 'COMPLETED') return 'success'
  if (status === 'APPROVED' || status === 'IN_TRANSIT') return 'warning'
  if (status === 'REJECTED' || status === 'CANCELLED' || status === 'REVERSED') return 'danger'
  return 'info'
}

export function stockTransferLineStatusLabel(status?: string | null): string {
  if (!status) return '—'
  return STOCK_TRANSFER_LINE_STATUS_LABELS[status as StockTransferLineStatus] ?? status
}
