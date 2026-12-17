import type { TagType } from '@/utils/gad/common/display'

export type Id = string

export type StockFreezeStatus = 'FROZEN' | 'RELEASED' | 'CANCELLED'

export type StockFreezeSourceType = 'COUNT' | 'QUALITY' | 'EXCEPTION' | 'MANUAL' | 'OTHER'

export type StockFreezeActionCode = 'VIEW' | 'RELEASE' | 'CANCEL'

export interface StockFreezeVO {
  id: Id
  companyId: Id
  freezeNo: string
  itemId: Id
  itemCode?: string
  itemName?: string
  locationId?: Id
  lotNo?: string
  freezeQty?: string
  sourceType?: StockFreezeSourceType
  sourceBusinessId?: Id | null
  freezeReason?: string
  status: StockFreezeStatus
  frozenBy?: Id
  frozenAt?: string
  releasedBy?: Id | null
  releasedAt?: string | null
  releaseReason?: string | null
  reviewerId?: Id | null
  reviewedAt?: string | null
  createdAt?: string
  availableActions?: StockFreezeActionCode[]
}

export interface StockFreezeQuery {
  companyId?: Id
  status?: StockFreezeStatus
  sourceType?: StockFreezeSourceType
  itemId?: Id
  locationId?: Id
  keyword?: string
  beginDate?: string
  endDate?: string
  pageNum?: number
  pageSize?: number
}

export interface StockFreezeUpsertPayload {
  companyId: Id
  itemId: Id
  locationId: Id
  lotNo: string | null
  freezeQty: string
  sourceType: StockFreezeSourceType
  sourceBusinessId: Id | null
  freezeReason: string
}

export const STOCK_FREEZE_STATUS_LABELS: Record<StockFreezeStatus, string> = {
  FROZEN: '冻结中',
  RELEASED: '已解冻',
  CANCELLED: '已取消'
}

export const STOCK_FREEZE_STATUS_OPTIONS: Array<{ value: StockFreezeStatus; label: string }> = [
  { value: 'FROZEN', label: '冻结中' },
  { value: 'RELEASED', label: '已解冻' },
  { value: 'CANCELLED', label: '已取消' }
]

export const STOCK_FREEZE_SOURCE_TYPE_LABELS: Record<StockFreezeSourceType, string> = {
  COUNT: '盘点冻结',
  QUALITY: '质量冻结',
  EXCEPTION: '异常冻结',
  MANUAL: '手工冻结',
  OTHER: '其他'
}

export const STOCK_FREEZE_SOURCE_TYPE_OPTIONS: Array<{ value: StockFreezeSourceType; label: string }> = [
  { value: 'COUNT', label: '盘点冻结' },
  { value: 'QUALITY', label: '质量冻结' },
  { value: 'EXCEPTION', label: '异常冻结' },
  { value: 'MANUAL', label: '手工冻结' },
  { value: 'OTHER', label: '其他' }
]

export function stockFreezeStatusLabel(status?: string | null): string {
  if (!status) return '—'
  return STOCK_FREEZE_STATUS_LABELS[status as StockFreezeStatus] ?? status
}

export function stockFreezeStatusTagType(status?: string | null): TagType {
  if (status === 'RELEASED') return 'success'
  if (status === 'FROZEN') return 'warning'
  if (status === 'CANCELLED') return 'danger'
  return 'info'
}

export function stockFreezeSourceTypeLabel(sourceType?: string | null): string {
  if (!sourceType) return '—'
  return STOCK_FREEZE_SOURCE_TYPE_LABELS[sourceType as StockFreezeSourceType] ?? sourceType
}
