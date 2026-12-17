import type { TagType } from '@/utils/gad/common/display'

export type Id = string

export type StockCountStatus =
  | 'DRAFT'
  | 'RELEASED'
  | 'COUNTING'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'POSTED'
  | 'CANCELLED'

export type StockCountType = 'PERIODIC' | 'TEMPORARY' | 'SPOT'

export type StockCountScope = 'COMPANY' | 'LOCATION' | 'CATEGORY' | 'ITEM'

export type StockCountLineStatus = 'PENDING' | 'COUNTED' | 'RECOUNTED' | 'CONFIRMED' | 'POSTED'

export type StockCountReviewResult = 'APPROVED' | 'REJECTED'

export type StockCountActionCode =
  | 'VIEW'
  | 'EDIT'
  | 'RELEASE'
  | 'START'
  | 'ENTRY'
  | 'RECOUNT'
  | 'SUBMIT'
  | 'CONFIRM'
  | 'REJECT'
  | 'POST'
  | 'CANCEL'
  | 'REMOVE'

export interface StockCountLineVO {
  id: Id
  countId?: Id
  lineNo?: number | null
  itemId: Id
  itemCode?: string
  itemName?: string
  locationId?: Id
  lotNo?: string
  unitCode?: string
  bookQty?: string | null
  countedQty?: string | null
  differenceQty?: string | null
  differenceReason?: string | null
  counterId?: Id | null
  countedAt?: string | null
  recountQty?: string | null
  recounterId?: Id | null
  recountedAt?: string | null
  lineStatus?: StockCountLineStatus
}

export interface StockCountVO {
  id: Id
  companyId: Id
  countNo: string
  countType?: StockCountType
  countScope?: StockCountScope
  locationId?: Id
  categoryId?: Id
  plannedAt?: string
  snapshotAt?: string
  status: StockCountStatus
  freezeStock?: number
  ownerId?: Id
  submittedBy?: Id
  submittedAt?: string
  reviewerId?: Id
  reviewedAt?: string
  reviewResult?: StockCountReviewResult | string
  reviewComment?: string
  postedAt?: string
  remark?: string
  createdBy?: Id
  createdAt?: string
  updatedAt?: string
  lines?: StockCountLineVO[]
  availableActions?: StockCountActionCode[]
}

export interface StockCountQuery {
  companyId?: Id
  status?: StockCountStatus
  countType?: StockCountType
  countScope?: StockCountScope
  locationId?: Id
  ownerId?: Id
  keyword?: string
  beginDate?: string
  endDate?: string
  pageNum?: number
  pageSize?: number
}

export interface StockCountUpsertPayload {
  companyId: Id
  countType: StockCountType
  countScope: StockCountScope
  locationId: Id | null
  categoryId: Id | null
  plannedAt: string | null
  freezeStock: number
  ownerId: Id | null
  remark: string | null
}

export interface StockCountReleasePayload {
  itemIds?: Id[]
}

export interface StockCountEntryItem {
  lineId: Id
  countedQty: string
  differenceReason: string | null
}

export interface StockCountEntryPayload {
  items: StockCountEntryItem[]
}

export interface StockCountRecountItem {
  lineId: Id
  recountQty: string
  differenceReason: string | null
}

export interface StockCountRecountPayload {
  items: StockCountRecountItem[]
}

export const STOCK_COUNT_STATUS_LABELS: Record<StockCountStatus, string> = {
  DRAFT: '草稿',
  RELEASED: '已发布',
  COUNTING: '盘点中',
  SUBMITTED: '已提交',
  APPROVED: '已审批',
  REJECTED: '已驳回',
  POSTED: '已过账',
  CANCELLED: '已取消'
}

export const STOCK_COUNT_STATUS_OPTIONS: Array<{ value: StockCountStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'RELEASED', label: '已发布' },
  { value: 'COUNTING', label: '盘点中' },
  { value: 'SUBMITTED', label: '已提交' },
  { value: 'APPROVED', label: '已审批' },
  { value: 'REJECTED', label: '已驳回' },
  { value: 'POSTED', label: '已过账' },
  { value: 'CANCELLED', label: '已取消' }
]

export const STOCK_COUNT_TYPE_LABELS: Record<StockCountType, string> = {
  PERIODIC: '周期盘点',
  TEMPORARY: '临时盘点',
  SPOT: '抽盘'
}

export const STOCK_COUNT_TYPE_OPTIONS: Array<{ value: StockCountType; label: string }> = [
  { value: 'PERIODIC', label: '周期盘点' },
  { value: 'TEMPORARY', label: '临时盘点' },
  { value: 'SPOT', label: '抽盘' }
]

export const STOCK_COUNT_SCOPE_LABELS: Record<StockCountScope, string> = {
  COMPANY: '全公司',
  LOCATION: '按仓位',
  CATEGORY: '按物品分类',
  ITEM: '按指定物品'
}

export const STOCK_COUNT_SCOPE_OPTIONS: Array<{ value: StockCountScope; label: string }> = [
  { value: 'COMPANY', label: '全公司' },
  { value: 'LOCATION', label: '按仓位' },
  { value: 'CATEGORY', label: '按物品分类' },
  { value: 'ITEM', label: '按指定物品' }
]

export const STOCK_COUNT_LINE_STATUS_LABELS: Record<StockCountLineStatus, string> = {
  PENDING: '待录入',
  COUNTED: '已初盘',
  RECOUNTED: '已复盘',
  CONFIRMED: '已确认',
  POSTED: '已过账'
}

export function stockCountStatusLabel(status?: string | null): string {
  if (!status) return '—'
  return STOCK_COUNT_STATUS_LABELS[status as StockCountStatus] ?? status
}

export function stockCountStatusTagType(status?: string | null): TagType {
  if (status === 'POSTED') return 'success'
  if (status === 'APPROVED' || status === 'SUBMITTED') return 'warning'
  if (status === 'REJECTED' || status === 'CANCELLED') return 'danger'
  return 'info'
}

export function stockCountTypeLabel(type?: string | null): string {
  if (!type) return '—'
  return STOCK_COUNT_TYPE_LABELS[type as StockCountType] ?? type
}

export function stockCountScopeLabel(scope?: string | null): string {
  if (!scope) return '—'
  return STOCK_COUNT_SCOPE_LABELS[scope as StockCountScope] ?? scope
}

export function stockCountLineStatusLabel(status?: string | null): string {
  if (!status) return '—'
  return STOCK_COUNT_LINE_STATUS_LABELS[status as StockCountLineStatus] ?? status
}
