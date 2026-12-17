import type { TagType } from '@/utils/gad/common/display'

export type CanteenMealImportLineStatus = 'PENDING' | 'VALID' | 'INVALID' | 'IMPORTED' | 'SKIPPED'

export interface CanteenMealImportLineQuery {
  pageNum: number
  pageSize: number
  companyId?: string
  batchId?: string
  lineStatus?: string
  keyword?: string
}

export interface CanteenMealImportLineVO {
  id: string
  batchId: string
  lineNo?: string | null
  sourceRecordNo?: string | null
  sourceSnapshot?: string | null
  normalizedSnapshot?: string | null
  targetMealRecordId?: string | null
  lineStatus: string
  errorMessage?: string | null
  idempotencyKey?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface CanteenMealImportLineUpsertPayload {
  companyId: string
  batchId: string
  lineNo: number
  sourceRecordNo?: string | null
  sourceSnapshot: string
  idempotencyKey: string
  changeReason?: string | null
}

export const CANTEEN_MEAL_IMPORT_LINE_STATUS_OPTIONS: Array<{
  value: CanteenMealImportLineStatus
  label: string
}> = [
  { value: 'PENDING', label: '待预检' },
  { value: 'VALID', label: '校验通过' },
  { value: 'INVALID', label: '校验失败' },
  { value: 'IMPORTED', label: '已导入' },
  { value: 'SKIPPED', label: '已跳过' }
]

export function mealImportLineStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = CANTEEN_MEAL_IMPORT_LINE_STATUS_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function mealImportLineStatusTagType(value?: string | null): TagType {
  if (value === 'VALID' || value === 'IMPORTED') return 'success'
  if (value === 'INVALID') return 'danger'
  if (value === 'SKIPPED') return 'info'
  return 'warning'
}
