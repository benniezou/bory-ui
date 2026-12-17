import type { TagType } from '@/utils/gad/common/display'

export type AdjustmentType = 'REVERSAL' | 'INCREASE' | 'DECREASE' | 'CORRECTION'
export type AdjustmentStatus = 'DRAFT' | 'CONFIRMED' | 'POSTED' | 'CANCELLED'

export interface ExpenseAdjustmentQuery {
  pageNum: number
  pageSize: number
  companyId: string
  keyword?: string
  originalExpenseId?: string
  adjustmentType?: string
  adjustmentStatus?: string
}

export interface ExpenseAdjustmentVO {
  id: string
  companyId?: string | null
  adjustmentNo: string
  originalExpenseId?: string | null
  adjustmentType: AdjustmentType | string
  adjustmentReason?: string | null
  adjustmentAmount?: string | null
  currencyCode?: string | null
  adjustmentDate?: string | null
  adjustmentStatus: AdjustmentStatus | string
  reviewedBy?: string | null
  reviewedAt?: string | null
  createdBy?: string | null
  createdAt?: string | null
}

export interface ExpenseAdjustmentUpsertPayload {
  companyId: string
  originalExpenseId: string
  adjustmentType: string
  adjustmentReason: string
  adjustmentAmount: number
  currencyCode: string
  adjustmentDate: string
  reason?: string | null
}

export interface ExpenseAdjustmentActionPayload {
  id: string
  companyId: string
  reason?: string | null
}

export const ADJUSTMENT_TYPE_OPTIONS: Array<{ value: AdjustmentType; label: string }> = [
  { value: 'REVERSAL', label: '冲销' },
  { value: 'INCREASE', label: '调增' },
  { value: 'DECREASE', label: '调减' },
  { value: 'CORRECTION', label: '更正' }
]

export const ADJUSTMENT_STATUS_OPTIONS: Array<{ value: AdjustmentStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'POSTED', label: '已过账' },
  { value: 'CANCELLED', label: '已取消' }
]

export function adjustmentTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const hit = ADJUSTMENT_TYPE_OPTIONS.find((item) => item.value === value)
  return hit ? hit.label : value
}

export function adjustmentTypeTagType(value?: string | null): TagType {
  switch (value) {
    case 'REVERSAL':
      return 'danger'
    case 'INCREASE':
      return 'warning'
    case 'DECREASE':
      return 'success'
    default:
      return 'info'
  }
}

export function adjustmentStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const hit = ADJUSTMENT_STATUS_OPTIONS.find((item) => item.value === value)
  return hit ? hit.label : value
}

export function adjustmentStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'CONFIRMED':
    case 'POSTED':
      return 'success'
    case 'DRAFT':
      return 'warning'
    default:
      return 'info'
  }
}

/** 仅草稿(DRAFT)状态的费用调整允许修改。 */
export function canEditAdjustment(status?: string | null): boolean {
  return status === 'DRAFT'
}

/** 仅草稿(DRAFT)状态允许确认。 */
export function canConfirmAdjustment(status?: string | null): boolean {
  return status === 'DRAFT'
}

/** 仅已确认(CONFIRMED)状态允许过账。 */
export function canPostAdjustment(status?: string | null): boolean {
  return status === 'CONFIRMED'
}

/** 草稿(DRAFT)或已确认(CONFIRMED)状态允许取消。 */
export function canCancelAdjustment(status?: string | null): boolean {
  return status === 'DRAFT' || status === 'CONFIRMED'
}

/** 当前状态可流转到的目标状态（DRAFT→CONFIRMED/CANCELLED；CONFIRMED→POSTED/CANCELLED）。 */
export function adjustmentStatusTargets(status?: string | null): AdjustmentStatus[] {
  switch (status) {
    case 'DRAFT':
      return ['CONFIRMED', 'CANCELLED']
    case 'CONFIRMED':
      return ['POSTED', 'CANCELLED']
    default:
      return []
  }
}
