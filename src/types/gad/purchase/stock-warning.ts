import type { TagType } from '@/utils/gad/common/display'

export type Id = string

export type StockWarningStatus = 'OPEN' | 'ACKNOWLEDGED' | 'PROCESSING' | 'CLOSED' | 'IGNORED'

export type StockWarningType = 'LOW_STOCK' | 'OUT_OF_STOCK' | 'OVER_STOCK' | 'OTHER'

export type StockWarningLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'

export type StockWarningActionCode = 'VIEW' | 'ACKNOWLEDGE' | 'PROCESS' | 'CLOSE' | 'IGNORE' | 'REOPEN'

export interface StockWarningVO {
  id: Id
  companyId: Id
  warningNo: string
  itemId: Id
  itemCode?: string
  itemName?: string
  locationId?: Id | null
  warningType?: StockWarningType
  warningLevel?: StockWarningLevel
  currentQty?: string | null
  thresholdQty?: string | null
  suggestedQty?: string | null
  status: StockWarningStatus
  triggeredAt?: string
  acknowledgedBy?: Id | null
  acknowledgedAt?: string | null
  handledBy?: Id | null
  handledAt?: string | null
  handlingResult?: string | null
  relatedRequestId?: Id | null
  closedAt?: string | null
  createdAt?: string
  availableActions?: StockWarningActionCode[]
}

export interface StockWarningQuery {
  companyId?: Id
  status?: StockWarningStatus
  warningType?: StockWarningType
  warningLevel?: StockWarningLevel
  itemId?: Id
  keyword?: string
  pageNum?: number
  pageSize?: number
}

export interface StockWarningActionPayload {
  handlingResult?: string | null
  relatedRequestId?: Id | null
  reason?: string | null
}

export const STOCK_WARNING_STATUS_LABELS: Record<StockWarningStatus, string> = {
  OPEN: '待确认',
  ACKNOWLEDGED: '已确认',
  PROCESSING: '处理中',
  CLOSED: '已关闭',
  IGNORED: '已忽略'
}

export const STOCK_WARNING_STATUS_OPTIONS: Array<{ value: StockWarningStatus; label: string }> = [
  { value: 'OPEN', label: '待确认' },
  { value: 'ACKNOWLEDGED', label: '已确认' },
  { value: 'PROCESSING', label: '处理中' },
  { value: 'CLOSED', label: '已关闭' },
  { value: 'IGNORED', label: '已忽略' }
]

export const STOCK_WARNING_TYPE_LABELS: Record<StockWarningType, string> = {
  LOW_STOCK: '低库存',
  OUT_OF_STOCK: '缺货',
  OVER_STOCK: '超储',
  OTHER: '其他'
}

export const STOCK_WARNING_TYPE_OPTIONS: Array<{ value: StockWarningType; label: string }> = [
  { value: 'LOW_STOCK', label: '低库存' },
  { value: 'OUT_OF_STOCK', label: '缺货' },
  { value: 'OVER_STOCK', label: '超储' },
  { value: 'OTHER', label: '其他' }
]

export const STOCK_WARNING_LEVEL_LABELS: Record<StockWarningLevel, string> = {
  LOW: '低',
  MEDIUM: '中',
  HIGH: '高',
  CRITICAL: '紧急'
}

export const STOCK_WARNING_LEVEL_OPTIONS: Array<{ value: StockWarningLevel; label: string }> = [
  { value: 'LOW', label: '低' },
  { value: 'MEDIUM', label: '中' },
  { value: 'HIGH', label: '高' },
  { value: 'CRITICAL', label: '紧急' }
]

export function stockWarningStatusLabel(status?: string | null): string {
  if (!status) return '—'
  return STOCK_WARNING_STATUS_LABELS[status as StockWarningStatus] ?? status
}

export function stockWarningStatusTagType(status?: string | null): TagType {
  if (status === 'CLOSED') return 'success'
  if (status === 'ACKNOWLEDGED' || status === 'PROCESSING') return 'warning'
  if (status === 'IGNORED') return 'info'
  return 'danger'
}

export function stockWarningTypeLabel(type?: string | null): string {
  if (!type) return '—'
  return STOCK_WARNING_TYPE_LABELS[type as StockWarningType] ?? type
}

export function stockWarningLevelLabel(level?: string | null): string {
  if (!level) return '—'
  return STOCK_WARNING_LEVEL_LABELS[level as StockWarningLevel] ?? level
}

export function stockWarningLevelTagType(level?: string | null): TagType {
  if (level === 'CRITICAL' || level === 'HIGH') return 'danger'
  if (level === 'MEDIUM') return 'warning'
  return 'info'
}
