import type { TagType } from '@/utils/gad/common/display'

/**
 * GAD-03 资源预约类型（`/gad/resource/booking`）。
 */

export type ResourceBookingStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'CONFIRMED'
  | 'IN_USE'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'NO_SHOW'

export interface ResourceBookingQuery {
  pageNum: number
  pageSize: number
  companyId: string
  resourceId?: string
  status?: string
  applicantId?: string
  keyword?: string
}

export interface ResourceBookingVO {
  id: string
  companyId?: string | null
  bookingNo?: string | null
  resourceId?: string | null
  applicantId?: string | null
  applicantDeptId?: string | null
  bookingPurpose?: string | null
  startAt?: string | null
  endAt?: string | null
  bookingQty?: number | null
  attendeeCount?: number | null
  status?: ResourceBookingStatus | string | null
  submittedAt?: string | null
  confirmedBy?: string | null
  confirmedAt?: string | null
  checkedInAt?: string | null
  checkedOutAt?: string | null
  cancelReason?: string | null
  ruleVersion?: number | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface ResourceBookingUpsertPayload {
  companyId: string
  resourceId: string
  applicantDeptId?: string | null
  bookingPurpose: string
  startAt: string
  endAt: string
  bookingQty?: number
  attendeeCount?: number | null
  ruleVersion?: number | null
}

export interface ResourceBookingActionPayload {
  reason?: string | null
  cancelReason?: string | null
}

export const RESOURCE_BOOKING_STATUS_OPTIONS: Array<{ value: ResourceBookingStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'SUBMITTED', label: '待确认' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'IN_USE', label: '使用中' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'REJECTED', label: '已拒绝' },
  { value: 'CANCELLED', label: '已取消' },
  { value: 'NO_SHOW', label: '未到场' }
]

export const RESOURCE_BOOKING_CANCELLABLE_STATUSES: string[] = ['DRAFT', 'SUBMITTED', 'CONFIRMED']

export function resourceBookingStatusLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'DRAFT') return '草稿'
  if (value === 'SUBMITTED') return '待确认'
  if (value === 'CONFIRMED') return '已确认'
  if (value === 'IN_USE') return '使用中'
  if (value === 'COMPLETED') return '已完成'
  if (value === 'REJECTED') return '已拒绝'
  if (value === 'CANCELLED') return '已取消'
  if (value === 'NO_SHOW') return '未到场'
  return value
}

export function resourceBookingStatusTagType(value?: string | null): TagType {
  if (value === 'COMPLETED' || value === 'CONFIRMED') return 'success'
  if (value === 'IN_USE' || value === 'SUBMITTED') return 'warning'
  if (value === 'REJECTED') return 'danger'
  if (value === 'NO_SHOW') return 'danger'
  return 'info'
}
