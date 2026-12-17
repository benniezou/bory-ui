import type { TagType } from '@/utils/gad/common/display'

export type Id = string

export type StockScrapStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'POSTED'
  | 'CANCELLED'
  | 'REVERSED'

export type StockScrapDisposalMethod = 'DISCARD' | 'RECYCLE' | 'OTHER'

export type StockScrapReviewResult = 'APPROVED' | 'REJECTED'

export type StockScrapActionCode =
  | 'VIEW'
  | 'EDIT'
  | 'SUBMIT'
  | 'CONFIRM'
  | 'REJECT'
  | 'DISPOSE'
  | 'CANCEL'
  | 'REMOVE'

export interface StockScrapLineVO {
  id: Id
  scrapId?: Id
  lineNo?: number | null
  itemId: Id
  itemCode?: string
  itemName?: string
  locationId?: Id
  lotNo?: string
  unitCode?: string
  scrapQty?: string
  unitCost?: string
  scrapAmount?: string
  reasonDetail?: string
}

export interface StockScrapVO {
  id: Id
  companyId: Id
  scrapNo: string
  scrapDate?: string
  applicantId?: Id
  scrapReason?: string
  disposalMethod?: StockScrapDisposalMethod
  status: StockScrapStatus
  submittedAt?: string
  reviewerId?: Id
  reviewedAt?: string
  reviewResult?: StockScrapReviewResult | string
  reviewComment?: string
  confirmedBy?: Id
  confirmedAt?: string
  remark?: string
  createdBy?: Id
  createdAt?: string
  lines?: StockScrapLineVO[]
  availableActions?: StockScrapActionCode[]
}

export interface StockScrapQuery {
  companyId?: Id
  status?: StockScrapStatus
  applicantId?: Id
  keyword?: string
  beginDate?: string
  endDate?: string
  pageNum?: number
  pageSize?: number
}

export interface StockScrapLineInput {
  itemId: Id
  locationId: Id
  lotNo: string | null
  scrapQty: string
  reasonDetail: string | null
}

export interface StockScrapUpsertPayload {
  companyId: Id
  scrapDate: string | null
  applicantId: Id | null
  scrapReason: string
  disposalMethod: StockScrapDisposalMethod
  remark: string | null
  lines: StockScrapLineInput[]
}

export const STOCK_SCRAP_STATUS_LABELS: Record<StockScrapStatus, string> = {
  DRAFT: '草稿',
  SUBMITTED: '已提交',
  APPROVED: '已审批',
  REJECTED: '已驳回',
  POSTED: '已处置',
  CANCELLED: '已取消',
  REVERSED: '已冲销'
}

export const STOCK_SCRAP_STATUS_OPTIONS: Array<{ value: StockScrapStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'SUBMITTED', label: '已提交' },
  { value: 'APPROVED', label: '已审批' },
  { value: 'REJECTED', label: '已驳回' },
  { value: 'POSTED', label: '已处置' },
  { value: 'CANCELLED', label: '已取消' },
  { value: 'REVERSED', label: '已冲销' }
]

export const STOCK_SCRAP_DISPOSAL_METHOD_LABELS: Record<StockScrapDisposalMethod, string> = {
  DISCARD: '销毁',
  RECYCLE: '回收',
  OTHER: '其他'
}

export const STOCK_SCRAP_DISPOSAL_METHOD_OPTIONS: Array<{ value: StockScrapDisposalMethod; label: string }> = [
  { value: 'DISCARD', label: '销毁' },
  { value: 'RECYCLE', label: '回收' },
  { value: 'OTHER', label: '其他' }
]

export function stockScrapStatusLabel(status?: string | null): string {
  if (!status) return '—'
  return STOCK_SCRAP_STATUS_LABELS[status as StockScrapStatus] ?? status
}

export function stockScrapStatusTagType(status?: string | null): TagType {
  if (status === 'POSTED') return 'success'
  if (status === 'APPROVED' || status === 'SUBMITTED') return 'warning'
  if (status === 'REJECTED' || status === 'CANCELLED' || status === 'REVERSED') return 'danger'
  return 'info'
}

export function stockScrapDisposalMethodLabel(method?: string | null): string {
  if (!method) return '—'
  return STOCK_SCRAP_DISPOSAL_METHOD_LABELS[method as StockScrapDisposalMethod] ?? method
}
