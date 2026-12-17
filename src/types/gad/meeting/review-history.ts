import type { TagType } from '@/utils/gad/common/display'

export type ReviewBusinessType = 'APPLICATION' | 'BOOKING' | 'ARRANGEMENT'
export type ReviewResult = 'APPROVED' | 'REJECTED' | 'RETURNED'

export interface ReviewHistoryQuery {
  companyId: string
  businessType?: string
  businessId?: string
}

export interface ReviewHistoryVO {
  id: string
  companyId?: string | null
  businessType?: string | null
  businessId?: string | null
  reviewSequence?: number | null
  reviewResult?: string | null
  reviewerId?: string | null
  reviewComment?: string | null
  reviewedAt?: string | null
  attachmentRelationId?: string | null
  createdAt?: string | null
}

export const REVIEW_BUSINESS_TYPE_OPTIONS: Array<{ value: ReviewBusinessType; label: string }> = [
  { value: 'APPLICATION', label: 'APPLICATION（会议申请）' },
  { value: 'BOOKING', label: 'BOOKING（会议预订）' },
  { value: 'ARRANGEMENT', label: 'ARRANGEMENT（会议安排）' }
]

export const REVIEW_RESULT_OPTIONS: Array<{ value: ReviewResult; label: string }> = [
  { value: 'APPROVED', label: 'APPROVED（通过）' },
  { value: 'REJECTED', label: 'REJECTED（驳回）' },
  { value: 'RETURNED', label: 'RETURNED（退回修改）' }
]

export function reviewBusinessTypeLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'APPLICATION') return '会议申请'
  if (value === 'BOOKING') return '会议预订'
  if (value === 'ARRANGEMENT') return '会议安排'
  return value
}

export function reviewResultLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'APPROVED') return '通过'
  if (value === 'REJECTED') return '驳回'
  if (value === 'RETURNED') return '退回修改'
  return value
}

export function reviewResultTagType(value?: string | null): TagType {
  if (value === 'APPROVED') return 'success'
  if (value === 'REJECTED') return 'danger'
  if (value === 'RETURNED') return 'warning'
  return 'info'
}
