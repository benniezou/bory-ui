import type { TagType } from '@/utils/gad/common/display'

export type Id = string

export type ViolationResponsibilityType = 'DRIVER' | 'COMPANY' | 'SHARED' | 'UNKNOWN'

export type ViolationHandlingStatus =
  | 'UNPROCESSED'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'DISPUTED'
  | 'CANCELLED'

export interface ViolationQuery {
  pageNum: number
  pageSize: number
  companyId?: string
  siteId?: string
  vehicleId?: string
  driverId?: string
  handlingStatus?: string
  responsibilityType?: string
  keyword?: string
}

export interface ViolationVO {
  id: Id
  companyId?: string | null
  siteId?: string | null
  violationNo?: string | null
  vehicleId?: string | null
  driverId?: string | null
  tripId?: string | null
  violationAt?: string | null
  violationLocation?: string | null
  violationType?: string | null
  violationDescription?: string | null
  penaltyAmount?: number | string | null
  currencyCode?: string | null
  penaltyPoints?: number | null
  responsibilityType?: ViolationResponsibilityType | string | null
  handlingStatus?: ViolationHandlingStatus | string | null
  handledBy?: string | null
  handledAt?: string | null
  expenseId?: string | null
  fileRelationId?: string | null
  remark?: string | null
  createdBy?: string | null
  createdAt?: string | null
}

export interface ViolationUpsertPayload {
  companyId: Id
  siteId: Id
  vehicleId: Id
  driverId?: Id | null
  tripId?: Id | null
  violationAt: string
  violationLocation?: string | null
  violationType: string
  violationDescription?: string | null
  penaltyAmount?: number | null
  currencyCode?: string | null
  penaltyPoints?: number | null
  responsibilityType?: ViolationResponsibilityType | null
  expenseId?: Id | null
  fileRelationId?: Id | null
  remark?: string | null
}

export interface ViolationActionPayload {
  companyId: Id
  reason?: string | null
  comment?: string | null
  remark?: string | null
}

export const RESPONSIBILITY_TYPE_OPTIONS: Array<{
  value: ViolationResponsibilityType
  label: string
}> = [
  { value: 'DRIVER', label: '驾驶员责任' },
  { value: 'COMPANY', label: '公司责任' },
  { value: 'SHARED', label: '共同责任' },
  { value: 'UNKNOWN', label: '责任待定' }
]

export const VIOLATION_STATUS_OPTIONS: Array<{
  value: ViolationHandlingStatus
  label: string
}> = [
  { value: 'UNPROCESSED', label: '未处理' },
  { value: 'PROCESSING', label: '处理中' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'DISPUTED', label: '申诉中' },
  { value: 'CANCELLED', label: '已取消' }
]

export function responsibilityTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = RESPONSIBILITY_TYPE_OPTIONS.find(
    (item: { value: string; label: string }) => item.value === value
  )
  return found ? found.label : value
}

export function violationStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = VIOLATION_STATUS_OPTIONS.find(
    (item: { value: string; label: string }) => item.value === value
  )
  return found ? found.label : value
}

export function violationStatusTagType(value?: string | null): TagType {
  if (value === 'UNPROCESSED') return 'danger'
  if (value === 'PROCESSING') return 'warning'
  if (value === 'COMPLETED') return 'success'
  if (value === 'DISPUTED') return 'warning'
  if (value === 'CANCELLED') return 'info'
  return 'info'
}
