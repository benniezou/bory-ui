import type { TagType } from '@/utils/gad/common/display'

export type CanteenMealImportBatchStatus =
  | 'UPLOADED'
  | 'PRECHECKED'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED'

export interface CanteenMealImportBatchQuery {
  pageNum: number
  pageSize: number
  companyId?: string
  canteenId?: string
  sourceSystem?: string
  batchStatus?: string
  keyword?: string
}

export interface CanteenMealImportBatchVO {
  id: string
  companyId?: string | null
  batchNo: string
  canteenId: string
  sourceSystem: string
  fileRelationId?: string | null
  totalCount?: string | null
  successCount?: string | null
  failureCount?: string | null
  batchStatus: string
  uploadedBy?: string | null
  uploadedAt?: string | null
  confirmedBy?: string | null
  confirmedAt?: string | null
  completedAt?: string | null
  createdAt?: string | null
}

export interface CanteenMealImportBatchCreatePayload {
  companyId: string
  canteenId: string
  sourceSystem: string
  fileRelationId?: string | null
  changeReason?: string | null
}

export interface CanteenMealImportBatchActionPayload {
  companyId: string
  reason?: string
  changeReason?: string
}

export const CANTEEN_MEAL_IMPORT_BATCH_STATUS_OPTIONS: Array<{
  value: CanteenMealImportBatchStatus
  label: string
}> = [
  { value: 'UPLOADED', label: '已上传' },
  { value: 'PRECHECKED', label: '已预检' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'PROCESSING', label: '处理中' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'FAILED', label: '失败' },
  { value: 'CANCELLED', label: '已取消' }
]

export function mealImportBatchStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = CANTEEN_MEAL_IMPORT_BATCH_STATUS_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function mealImportBatchStatusTagType(value?: string | null): TagType {
  if (value === 'COMPLETED') return 'success'
  if (value === 'FAILED') return 'danger'
  if (value === 'CANCELLED') return 'info'
  if (value === 'CONFIRMED' || value === 'PROCESSING') return 'warning'
  return 'info'
}
