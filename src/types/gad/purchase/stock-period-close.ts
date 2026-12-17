import type { TagType } from '@/utils/gad/common/display'

export type Id = string

export type StockPeriodCloseStatus = 'OPEN' | 'CHECKING' | 'CLOSED' | 'REOPENED'

export type StockPeriodCloseActionCode = 'VIEW' | 'CHECK' | 'CLOSE' | 'REOPEN'

export interface StockPeriodSnapshotVO {
  id: Id
  closeId?: Id
  periodCode?: string
  itemId: Id
  itemCode?: string
  itemName?: string
  locationId?: Id | null
  lotNo?: string | null
  unitCode?: string
  openingQty?: string | null
  inboundQty?: string | null
  returnQty?: string | null
  issueQty?: string | null
  transferInQty?: string | null
  transferOutQty?: string | null
  scrapQty?: string | null
  adjustmentQty?: string | null
  closingQty?: string | null
  unitCost?: string | null
  closingAmount?: string | null
}

export interface StockPeriodCloseVO {
  id: Id
  companyId: Id
  periodCode: string
  closeVersion?: number
  status: StockPeriodCloseStatus
  totalItemCount?: number
  totalStockQty?: string | null
  totalStockAmount?: string | null
  transactionCutoff?: string | null
  closedBy?: Id | null
  closedAt?: string | null
  reopenedBy?: Id | null
  reopenedAt?: string | null
  reopenReason?: string | null
  checkResult?: string | null
  remark?: string | null
  createdAt?: string
  snapshots?: StockPeriodSnapshotVO[]
  availableActions?: StockPeriodCloseActionCode[]
}

export interface StockPeriodCloseQuery {
  companyId?: Id
  periodCode?: string
  status?: StockPeriodCloseStatus
  pageNum?: number
  pageSize?: number
}

export interface StockPeriodCloseGeneratePayload {
  companyId: Id
  periodCode: string
  remark: string | null
}

export interface StockPeriodCloseReopenPayload {
  reason: string
}

export const STOCK_PERIOD_CLOSE_STATUS_LABELS: Record<StockPeriodCloseStatus, string> = {
  OPEN: '待核对',
  CHECKING: '核对中',
  CLOSED: '已关闭',
  REOPENED: '已重开'
}

export const STOCK_PERIOD_CLOSE_STATUS_OPTIONS: Array<{ value: StockPeriodCloseStatus; label: string }> = [
  { value: 'OPEN', label: '待核对' },
  { value: 'CHECKING', label: '核对中' },
  { value: 'CLOSED', label: '已关闭' },
  { value: 'REOPENED', label: '已重开' }
]

export function stockPeriodCloseStatusLabel(status?: string | null): string {
  if (!status) return '—'
  return STOCK_PERIOD_CLOSE_STATUS_LABELS[status as StockPeriodCloseStatus] ?? status
}

export function stockPeriodCloseStatusTagType(status?: string | null): TagType {
  if (status === 'CLOSED') return 'success'
  if (status === 'CHECKING') return 'warning'
  if (status === 'REOPENED') return 'danger'
  return 'info'
}
