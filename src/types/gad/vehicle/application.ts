import type { TagType } from '@/utils/gad/common/display'

export type Id = string | number

export type VehicleApplicationType = 'OFFICIAL' | 'LOGISTICS' | 'PLANT' | 'OTHER'
export type VehicleApplicationStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'WITHDRAWN'
  | 'DISPATCHED'
  | 'COMPLETED'
  | 'CANCELLED'
export type VehicleApplicationReviewResult = 'PENDING' | 'APPROVED' | 'REJECTED' | 'RETURNED'
export type VehicleApplicationReviewDecision = 'APPROVED' | 'REJECTED' | 'RETURNED'

export interface VehicleApplicationQuery {
  companyId: string
  siteId?: string
  applicantId?: string
  applicationType?: VehicleApplicationType | ''
  applicationStatus?: VehicleApplicationStatus | ''
  keyword?: string
  /** yyyy-MM-dd HH:mm:ss */
  plannedDepartureFrom?: string
  /** yyyy-MM-dd HH:mm:ss */
  plannedDepartureTo?: string
  pageNum: number
  pageSize: number
}

export interface VehicleApplicationVO {
  id: string
  companyId: string
  siteId: string
  applicationNo: string
  applicantId: string | null
  applicantName: string | null
  departmentId: string | null
  departmentName: string | null
  contactMobile: string | null
  applicationType: string | null
  travelPurpose: string
  passengerCount: number | null
  departureLocationId: string | null
  departureAddress: string | null
  destinationLocationId: string | null
  destinationAddress: string | null
  plannedDepartureAt: string | null
  plannedReturnAt: string | null
  vehicleCategoryId: string | null
  assignedVehicleId: string | null
  assignedDriverId: string | null
  applicationStatus: string
  reviewLevel: number | null
  reviewResult: string | null
  reviewComment: string | null
  reviewedBy: string | null
  reviewedAt: string | null
  submittedAt: string | null
  remark: string | null
  version: number | null
  createdBy: string | null
  createdAt: string | null
  updatedBy: string | null
  updatedAt: string | null
}

export interface VehicleApplicationReviewVO {
  id: string
  companyId: string
  applicationId: string
  reviewLevel: number | null
  reviewerId: string | null
  reviewerName: string | null
  reviewResult: string | null
  reviewComment: string | null
  reviewedAt: string | null
  reviewSnapshot: string | null
  createdAt: string | null
}

export interface VehicleApplicationDetailVO extends VehicleApplicationVO {
  reviews?: VehicleApplicationReviewVO[]
}

export interface VehicleApplicationUpsertPayload {
  companyId: string
  siteId: string
  /** 仅新建时生效，编辑时后端忽略 */
  applicantId?: string | null
  /** 仅新建时生效，编辑时后端忽略 */
  applicantName?: string | null
  departmentId?: string | null
  departmentName?: string | null
  contactMobile?: string | null
  applicationType?: VehicleApplicationType | null
  travelPurpose: string
  passengerCount?: number | null
  departureLocationId?: string | null
  departureAddress?: string | null
  destinationLocationId?: string | null
  destinationAddress?: string | null
  /** yyyy-MM-dd HH:mm:ss */
  plannedDepartureAt: string
  /** yyyy-MM-dd HH:mm:ss */
  plannedReturnAt?: string | null
  vehicleCategoryId?: string | null
  remark?: string | null
}

export interface VehicleApplicationReviewPayload {
  companyId: string
  reviewResult: VehicleApplicationReviewDecision
  reviewComment?: string | null
}

export interface VehicleApplicationCancelPayload {
  companyId: string
  reason?: string | null
}

export const APPLICATION_TYPE_LABELS: Record<VehicleApplicationType, string> = {
  OFFICIAL: '公务用车',
  LOGISTICS: '物流用车',
  PLANT: '厂内用车',
  OTHER: '其他'
}

export const APPLICATION_TYPE_OPTIONS: Array<{ value: VehicleApplicationType; label: string }> = [
  { value: 'OFFICIAL', label: '公务用车' },
  { value: 'LOGISTICS', label: '物流用车' },
  { value: 'PLANT', label: '厂内用车' },
  { value: 'OTHER', label: '其他' }
]

export const APPLICATION_STATUS_LABELS: Record<VehicleApplicationStatus, string> = {
  DRAFT: '草稿',
  SUBMITTED: '已提交',
  UNDER_REVIEW: '审核中',
  APPROVED: '已通过',
  REJECTED: '已驳回',
  WITHDRAWN: '已撤回',
  DISPATCHED: '已派车',
  COMPLETED: '已完成',
  CANCELLED: '已取消'
}

export const APPLICATION_STATUS_OPTIONS: Array<{ value: VehicleApplicationStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'SUBMITTED', label: '已提交' },
  { value: 'UNDER_REVIEW', label: '审核中' },
  { value: 'APPROVED', label: '已通过' },
  { value: 'REJECTED', label: '已驳回' },
  { value: 'WITHDRAWN', label: '已撤回' },
  { value: 'DISPATCHED', label: '已派车' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'CANCELLED', label: '已取消' }
]

export const REVIEW_RESULT_LABELS: Record<VehicleApplicationReviewResult, string> = {
  PENDING: '待审核',
  APPROVED: '通过',
  REJECTED: '驳回',
  RETURNED: '退回修改'
}

export const REVIEW_DECISION_OPTIONS: Array<{
  value: VehicleApplicationReviewDecision
  label: string
}> = [
  { value: 'APPROVED', label: '通过' },
  { value: 'REJECTED', label: '驳回' },
  { value: 'RETURNED', label: '退回修改' }
]

export function applicationTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return APPLICATION_TYPE_LABELS[value as VehicleApplicationType] ?? value
}

export function applicationStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return APPLICATION_STATUS_LABELS[value as VehicleApplicationStatus] ?? value
}

export function reviewResultLabel(value?: string | null): string {
  if (!value) return '—'
  return REVIEW_RESULT_LABELS[value as VehicleApplicationReviewResult] ?? value
}

export function applicationStatusTagType(value?: string | null): TagType {
  if (value === 'APPROVED' || value === 'DISPATCHED' || value === 'COMPLETED') return 'success'
  if (value === 'SUBMITTED' || value === 'UNDER_REVIEW') return 'warning'
  if (value === 'REJECTED') return 'danger'
  return 'info'
}

export function reviewResultTagType(value?: string | null): TagType {
  if (value === 'APPROVED') return 'success'
  if (value === 'REJECTED') return 'danger'
  if (value === 'RETURNED') return 'warning'
  return 'info'
}

export function isApplicationReviewable(status?: string | null): boolean {
  return status === 'SUBMITTED' || status === 'UNDER_REVIEW'
}

export function isApplicationWithdrawable(status?: string | null): boolean {
  return status === 'SUBMITTED' || status === 'UNDER_REVIEW'
}

export function isApplicationCancellable(status?: string | null): boolean {
  return status === 'DRAFT' || status === 'SUBMITTED' || status === 'UNDER_REVIEW'
    || status === 'APPROVED'
}
