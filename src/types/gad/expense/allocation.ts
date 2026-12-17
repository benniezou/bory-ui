import type { TagType } from '@/utils/gad/common/display'

export type AllocationStatus = 'DRAFT' | 'CONFIRMED' | 'CANCELLED'

export interface AllocationQuery {
  pageNum: number
  pageSize: number
  companyId: string
  keyword?: string
  allocationStatus?: string
  sourceExpenseId?: string
  ruleId?: string
  allocationDateFrom?: string
  allocationDateTo?: string
}

export interface AllocationVO {
  id: string
  companyId?: string | null
  allocationNo: string
  sourceExpenseId?: string | null
  ruleId?: string | null
  ruleVersion?: number | null
  allocationDate?: string | null
  currencyCode?: string | null
  totalAmount?: string | null
  allocatedAmount?: string | null
  remainingAmount?: string | null
  allocationStatus: AllocationStatus | string
  allocationRemark?: string | null
  confirmedBy?: string | null
  confirmedAt?: string | null
  createdBy?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface AllocationUpsertPayload {
  companyId: string
  sourceExpenseId: string
  ruleId?: string | null
  allocationDate: string
  currencyCode: string
  totalAmount: number
  allocationRemark?: string | null
  reason?: string | null
}

export interface AllocationActionPayload {
  id: string
  companyId: string
  reason?: string | null
}

export interface AllocationValidateVO {
  allocationId?: string | null
  allocationNo?: string | null
  allocationStatus?: string | null
  currencyCode?: string | null
  totalAmount?: string | null
  lineCount?: number | null
  linesTotal?: string | null
  remainingAmount?: string | null
  balanced?: boolean | null
  valid?: boolean | null
  message?: string | null
}

export const ALLOCATION_STATUS_OPTIONS: Array<{ value: AllocationStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'CANCELLED', label: '已取消' }
]

export function allocationStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const hit = ALLOCATION_STATUS_OPTIONS.find((item) => item.value === value)
  return hit ? hit.label : value
}

export function allocationStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'CONFIRMED':
      return 'success'
    case 'DRAFT':
      return 'warning'
    default:
      return 'info'
  }
}

/** 仅草稿(DRAFT)状态的分摊单允许修改、重算与维护明细。 */
export function canEditAllocation(status?: string | null): boolean {
  return status === 'DRAFT'
}

/** 仅草稿(DRAFT)状态允许确认。 */
export function canConfirmAllocation(status?: string | null): boolean {
  return status === 'DRAFT'
}

/** 仅草稿(DRAFT)状态允许重算。 */
export function canRecalcAllocation(status?: string | null): boolean {
  return status === 'DRAFT'
}

/** 草稿(DRAFT)或已确认(CONFIRMED)状态允许取消。 */
export function canCancelAllocation(status?: string | null): boolean {
  return status === 'DRAFT' || status === 'CONFIRMED'
}
