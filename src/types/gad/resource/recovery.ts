import type { TagType } from '@/utils/gad/common/display'

export type ResourceRecoveryType = 'VOLUNTARY' | 'EXPIRED' | 'REASSIGN' | 'EMPLOYEE_EXIT' | 'OTHER'
export type ResourceRecoveryStatus = 'DRAFT' | 'SUBMITTED' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED'

export interface ResourceRecoveryQuery {
  companyId: string
  resourceId?: string
  status?: ResourceRecoveryStatus | ''
  recoveryType?: ResourceRecoveryType | ''
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface ResourceRecoveryVO {
  id: string
  companyId: string
  recoveryNo: string
  resourceId: string
  allocationId: string | null
  recoveryType: string
  recoveryReason: string | null
  recoveryLocationId: string | null
  resourceCondition: string | null
  status: string
  recoveredBy: string | null
  recoveredAt: string | null
  confirmedBy: string | null
  confirmedAt: string | null
  createdAt: string | null
}

export interface ResourceRecoveryUpsertPayload {
  companyId: string
  resourceId: string
  allocationId?: string | null
  recoveryType: ResourceRecoveryType
  recoveryReason: string
  recoveryLocationId?: string | null
  resourceCondition?: string | null
}

export interface ResourceRecoveryActionPayload {
  reason: string
}

export const RECOVERY_TYPE_OPTIONS: Array<{ value: ResourceRecoveryType; label: string }> = [
  { value: 'VOLUNTARY', label: '主动交回' },
  { value: 'EXPIRED', label: '到期回收' },
  { value: 'REASSIGN', label: '重新分配' },
  { value: 'EMPLOYEE_EXIT', label: '员工离职' },
  { value: 'OTHER', label: '其他' }
]

export const RECOVERY_STATUS_OPTIONS: Array<{ value: ResourceRecoveryStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'SUBMITTED', label: '已提交' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'REJECTED', label: '已驳回' },
  { value: 'CANCELLED', label: '已取消' }
]

export const RECOVERY_CANCELLABLE_STATUSES: string[] = ['DRAFT', 'SUBMITTED']

const RECOVERY_TYPE_LABELS: Record<string, string> = {
  VOLUNTARY: '主动交回',
  EXPIRED: '到期回收',
  REASSIGN: '重新分配',
  EMPLOYEE_EXIT: '员工离职',
  OTHER: '其他'
}

const RECOVERY_STATUS_LABELS: Record<string, string> = {
  DRAFT: '草稿',
  SUBMITTED: '已提交',
  CONFIRMED: '已确认',
  REJECTED: '已驳回',
  CANCELLED: '已取消'
}

const RECOVERY_STATUS_TAG_TYPES: Record<string, TagType> = {
  DRAFT: 'info',
  SUBMITTED: 'warning',
  CONFIRMED: 'success',
  REJECTED: 'danger',
  CANCELLED: 'info'
}

export function recoveryTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return RECOVERY_TYPE_LABELS[value] ?? value
}

export function recoveryStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return RECOVERY_STATUS_LABELS[value] ?? value
}

export function recoveryStatusTagType(value?: string | null): TagType {
  if (!value) return 'info'
  return RECOVERY_STATUS_TAG_TYPES[value] ?? 'info'
}
