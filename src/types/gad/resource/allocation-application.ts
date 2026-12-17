import type { TagType } from '@/utils/gad/common/display'

/**
 * GAD-03 资源分配申请类型（`/gad/resource/allocation-application`）。
 */

export type AllocationApplicationType = 'LONG_TERM' | 'TEMPORARY'

export type AllocationTargetType =
  | 'COMPANY'
  | 'DEPARTMENT'
  | 'PERSON'
  | 'PUBLIC_AREA'
  | 'MULTI_DEPARTMENT'

export type AllocationApplicationStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'WITHDRAWN'
  | 'APPROVED'
  | 'REJECTED'
  | 'RETURNED'
  | 'CONFIRMED'
  | 'CANCELLED'

export type AllocationApplicationLineStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'ALLOCATED' | 'CANCELLED'

export type AllocationReviewResult = 'APPROVED' | 'REJECTED' | 'RETURNED'

export interface AllocationApplicationQuery {
  pageNum: number
  pageSize: number
  companyId: string
  applicationType?: string
  targetType?: string
  status?: string
  applicantId?: string
  keyword?: string
}

export interface AllocationApplicationLineVO {
  id: string
  applicationId?: string | null
  lineNo?: number | null
  resourceId?: string | null
  managementMode?: string | null
  requestedQty?: number | null
  approvedQty?: number | null
  resourceCodeSnapshot?: string | null
  resourceNameSnapshot?: string | null
  categoryId?: string | null
  currentStatusSnapshot?: string | null
  currentLocationSnapshot?: string | null
  lineStatus?: AllocationApplicationLineStatus | string | null
  remark?: string | null
  createdAt?: string | null
}

export interface AllocationApplicationVO {
  id: string
  companyId?: string | null
  applicationNo?: string | null
  applicationType?: AllocationApplicationType | string | null
  applicantId?: string | null
  applicantDeptId?: string | null
  targetType?: AllocationTargetType | string | null
  targetDeptId?: string | null
  targetEmployeeId?: string | null
  targetLocationId?: string | null
  purpose?: string | null
  expectedStartAt?: string | null
  expectedEndAt?: string | null
  status?: AllocationApplicationStatus | string | null
  submittedAt?: string | null
  reviewerId?: string | null
  reviewedAt?: string | null
  reviewResult?: string | null
  reviewComment?: string | null
  confirmedAt?: string | null
  remark?: string | null
  createdBy?: string | null
  createdAt?: string | null
  updatedBy?: string | null
  updatedAt?: string | null
  lines?: AllocationApplicationLineVO[] | null
}

export interface AllocationApplicationLinePayload {
  resourceId: string
  requestedQty: number
  remark?: string | null
}

export interface AllocationApplicationUpsertPayload {
  companyId: string
  applicationType: string
  applicantDeptId?: string | null
  targetType: string
  targetDeptId?: string | null
  targetEmployeeId?: string | null
  targetLocationId?: string | null
  purpose: string
  expectedStartAt: string
  expectedEndAt?: string | null
  remark?: string | null
  lines: AllocationApplicationLinePayload[]
}

export interface AllocationReviewLineDecision {
  lineId: string
  approvedQty?: number | null
}

export interface AllocationReviewPayload {
  reviewResult: AllocationReviewResult
  reviewComment?: string | null
  lineDecisions?: AllocationReviewLineDecision[]
}

export interface AllocationConfirmPayload {
  targetDeptIds?: string[]
}

export interface AllocationActionPayload {
  changeReason?: string | null
}

export const ALLOCATION_APPLICATION_TYPE_OPTIONS: Array<{ value: AllocationApplicationType; label: string }> = [
  { value: 'LONG_TERM', label: '长期分配' },
  { value: 'TEMPORARY', label: '临时分配' }
]

export const ALLOCATION_TARGET_TYPE_OPTIONS: Array<{ value: AllocationTargetType; label: string }> = [
  { value: 'COMPANY', label: '公司' },
  { value: 'DEPARTMENT', label: '部门' },
  { value: 'PERSON', label: '人员' },
  { value: 'PUBLIC_AREA', label: '公共区域' },
  { value: 'MULTI_DEPARTMENT', label: '多部门' }
]

export const ALLOCATION_APPLICATION_STATUS_OPTIONS: Array<{ value: AllocationApplicationStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'SUBMITTED', label: '已提交' },
  { value: 'WITHDRAWN', label: '已撤回' },
  { value: 'APPROVED', label: '已审批' },
  { value: 'REJECTED', label: '已驳回' },
  { value: 'RETURNED', label: '已退回' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'CANCELLED', label: '已取消' }
]

export const ALLOCATION_REVIEW_RESULT_OPTIONS: Array<{ value: AllocationReviewResult; label: string }> = [
  { value: 'APPROVED', label: '通过' },
  { value: 'REJECTED', label: '驳回' },
  { value: 'RETURNED', label: '退回修改' }
]

export const ALLOCATION_LINE_STATUS_OPTIONS: Array<{ value: AllocationApplicationLineStatus; label: string }> = [
  { value: 'PENDING', label: '待审批' },
  { value: 'APPROVED', label: '已批准' },
  { value: 'REJECTED', label: '已驳回' },
  { value: 'ALLOCATED', label: '已分配' },
  { value: 'CANCELLED', label: '已取消' }
]

export const ALLOCATION_EDITABLE_STATUSES: string[] = ['DRAFT', 'RETURNED']
export const ALLOCATION_CANCELLABLE_STATUSES: string[] = ['DRAFT', 'SUBMITTED', 'RETURNED', 'APPROVED', 'REJECTED']

export function allocationApplicationTypeLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'LONG_TERM') return '长期分配'
  if (value === 'TEMPORARY') return '临时分配'
  return value
}

export function allocationTargetTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const option = ALLOCATION_TARGET_TYPE_OPTIONS.find(
    (item: { value: AllocationTargetType; label: string }) => item.value === value
  )
  return option ? option.label : value
}

export function allocationApplicationStatusLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'DRAFT') return '草稿'
  if (value === 'SUBMITTED') return '已提交'
  if (value === 'WITHDRAWN') return '已撤回'
  if (value === 'APPROVED') return '已审批'
  if (value === 'REJECTED') return '已驳回'
  if (value === 'RETURNED') return '已退回'
  if (value === 'CONFIRMED') return '已确认'
  if (value === 'CANCELLED') return '已取消'
  return value
}

export function allocationApplicationStatusTagType(value?: string | null): TagType {
  if (value === 'CONFIRMED' || value === 'APPROVED') return 'success'
  if (value === 'SUBMITTED') return 'warning'
  if (value === 'REJECTED') return 'danger'
  if (value === 'RETURNED') return 'warning'
  if (value === 'DRAFT' || value === 'WITHDRAWN' || value === 'CANCELLED') return 'info'
  return 'info'
}

export function allocationLineStatusLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'PENDING') return '待审批'
  if (value === 'APPROVED') return '已批准'
  if (value === 'REJECTED') return '已驳回'
  if (value === 'ALLOCATED') return '已分配'
  if (value === 'CANCELLED') return '已取消'
  return value
}

export function allocationLineStatusTagType(value?: string | null): TagType {
  if (value === 'ALLOCATED' || value === 'APPROVED') return 'success'
  if (value === 'REJECTED') return 'danger'
  if (value === 'CANCELLED') return 'info'
  return 'warning'
}

export function allocationReviewResultLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'APPROVED') return '通过'
  if (value === 'REJECTED') return '驳回'
  if (value === 'RETURNED') return '退回修改'
  return value
}
