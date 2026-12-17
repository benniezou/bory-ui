import type { TagType } from '@/utils/gad/common/display'

/** GAD-09 行政事务 - 行政服务申请类型契约（对应 `/gad/affair/service-request`）。 */

export type ServiceRequestStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'ACCEPTED'
  | 'PROCESSING'
  | 'WAITING_CONFIRM'
  | 'COMPLETED'
  | 'REJECTED'
  | 'WITHDRAWN'
  | 'CANCELLED'

export type ServicePriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'
export type ServiceReviewResult = 'PENDING' | 'APPROVED' | 'REJECTED' | 'RETURNED'
export type ServiceLineStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'COMPLETED'
export type ServiceHandlingType =
  | 'ACCEPT'
  | 'ASSIGN'
  | 'TRANSFER'
  | 'PROCESS'
  | 'WAIT'
  | 'COMPLETE'
  | 'REOPEN'

export type ServiceRequestAction =
  | 'VIEW'
  | 'CREATE'
  | 'EDIT'
  | 'SUBMIT'
  | 'ACCEPT'
  | 'REJECT'
  | 'ASSIGN'
  | 'TRANSFER'
  | 'PROCESS'
  | 'WAIT'
  | 'COMPLETE'
  | 'CONFIRM'
  | 'REOPEN'
  | 'WITHDRAW'
  | 'CANCEL'
  | 'EVALUATE'

export interface ServiceRequestQuery {
  companyId: string
  pageNum: number
  pageSize: number
  requestStatus?: string
  serviceItemId?: string
  applicantId?: string
  priority?: string
  keyword?: string
  requestedFrom?: string
  requestedTo?: string
}

export interface ServiceRequestLineInputPayload {
  requirementId?: string | null
  lineName: string
  lineDescription?: string | null
  requestedQuantity?: number | null
  unitCode?: string | null
}

export interface ServiceRequestUpsertPayload {
  companyId: string
  siteId?: string | null
  serviceItemId: string
  departmentId?: string | null
  departmentName?: string | null
  contactMobile?: string | null
  requestTitle: string
  requestDescription?: string | null
  priority?: string | null
  requestedAt?: string | null
  expectedCompleteAt?: string | null
  locationId?: string | null
  locationSnapshot?: string | null
  remark?: string | null
  lines: ServiceRequestLineInputPayload[]
}

export interface ServiceRequestActionPayload {
  reason?: string | null
  comment?: string | null
  nextHandlerId?: string | null
  handlingResult?: string | null
  handlingRemark?: string | null
  resultDescription?: string | null
}

export interface ServiceEvaluationPayload {
  serviceScore: number
  responseScore?: number | null
  qualityScore?: number | null
  evaluationContent?: string | null
}

export interface ServiceRequestVO {
  id: string
  companyId: string
  siteId?: string | null
  requestNo?: string | null
  serviceItemId?: string | null
  serviceCodeSnapshot?: string | null
  serviceNameSnapshot?: string | null
  applicantId?: string | null
  applicantName?: string | null
  departmentId?: string | null
  departmentName?: string | null
  contactMobile?: string | null
  requestTitle?: string | null
  requestDescription?: string | null
  priority?: string | null
  requestedAt?: string | null
  expectedCompleteAt?: string | null
  locationId?: string | null
  locationSnapshot?: string | null
  requestStatus?: string | null
  reviewResult?: string | null
  reviewComment?: string | null
  reviewedBy?: string | null
  reviewedAt?: string | null
  confirmedBy?: string | null
  confirmedAt?: string | null
  completedAt?: string | null
  remark?: string | null
  version?: number | null
  createdBy?: string | null
  createdAt?: string | null
  updatedBy?: string | null
  updatedAt?: string | null
  availableActions?: string[] | null
}

export interface ServiceRequestLineVO {
  id: string
  requestId?: string | null
  lineNo?: number | null
  requirementId?: string | null
  lineName?: string | null
  lineDescription?: string | null
  requestedQuantity?: string | null
  unitCode?: string | null
  lineStatus?: string | null
  resultDescription?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface ServiceHandlingRecordVO {
  id: string
  companyId?: string | null
  requestId?: string | null
  handlingNo?: string | null
  handlingType?: string | null
  handlerId?: string | null
  handlerName?: string | null
  handlingDepartmentId?: string | null
  previousHandlerId?: string | null
  nextHandlerId?: string | null
  handlingResult?: string | null
  handlingRemark?: string | null
  handledAt?: string | null
  createdAt?: string | null
}

export interface ServiceEvaluationVO {
  id: string
  companyId?: string | null
  requestId?: string | null
  evaluatorId?: string | null
  evaluatorName?: string | null
  serviceScore?: number | null
  responseScore?: number | null
  qualityScore?: number | null
  evaluationContent?: string | null
  evaluatedAt?: string | null
  createdAt?: string | null
}

export interface ServiceRequestDetailVO extends ServiceRequestVO {
  lines?: ServiceRequestLineVO[] | null
  handlingRecords?: ServiceHandlingRecordVO[] | null
  evaluation?: ServiceEvaluationVO | null
}

export const SERVICE_REQUEST_STATUS_OPTIONS: Array<{ value: ServiceRequestStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'SUBMITTED', label: '已提交' },
  { value: 'ACCEPTED', label: '已受理' },
  { value: 'PROCESSING', label: '处理中' },
  { value: 'WAITING_CONFIRM', label: '待确认' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'REJECTED', label: '已驳回' },
  { value: 'WITHDRAWN', label: '已撤回' },
  { value: 'CANCELLED', label: '已取消' }
]

export const SERVICE_PRIORITY_OPTIONS: Array<{ value: ServicePriority; label: string }> = [
  { value: 'LOW', label: '低' },
  { value: 'NORMAL', label: '普通' },
  { value: 'HIGH', label: '高' },
  { value: 'URGENT', label: '紧急' }
]

export const SERVICE_REVIEW_RESULT_OPTIONS: Array<{ value: ServiceReviewResult; label: string }> = [
  { value: 'PENDING', label: '待审核' },
  { value: 'APPROVED', label: '已通过' },
  { value: 'REJECTED', label: '已驳回' },
  { value: 'RETURNED', label: '已退回' }
]

export const SERVICE_LINE_STATUS_OPTIONS: Array<{ value: ServiceLineStatus; label: string }> = [
  { value: 'PENDING', label: '待处理' },
  { value: 'ACCEPTED', label: '已受理' },
  { value: 'REJECTED', label: '已驳回' },
  { value: 'COMPLETED', label: '已完成' }
]

export function serviceRequestStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = SERVICE_REQUEST_STATUS_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function serviceRequestStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'DRAFT':
      return 'info'
    case 'SUBMITTED':
      return 'warning'
    case 'ACCEPTED':
    case 'PROCESSING':
      return 'success'
    case 'WAITING_CONFIRM':
      return 'warning'
    case 'COMPLETED':
      return 'success'
    case 'REJECTED':
    case 'CANCELLED':
      return 'danger'
    case 'WITHDRAWN':
      return 'info'
    default:
      return 'info'
  }
}

export function servicePriorityLabel(value?: string | null): string {
  if (!value) return '—'
  const found = SERVICE_PRIORITY_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function servicePriorityTagType(value?: string | null): TagType {
  if (value === 'URGENT') return 'danger'
  if (value === 'HIGH') return 'warning'
  if (value === 'LOW') return 'info'
  if (value === 'NORMAL') return 'success'
  return 'info'
}

export function serviceReviewResultLabel(value?: string | null): string {
  if (!value) return '—'
  const found = SERVICE_REVIEW_RESULT_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function serviceLineStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = SERVICE_LINE_STATUS_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function serviceLineStatusTagType(value?: string | null): TagType {
  if (value === 'COMPLETED' || value === 'ACCEPTED') return 'success'
  if (value === 'REJECTED') return 'danger'
  return 'info'
}

export function serviceHandlingTypeLabel(value?: string | null): string {
  switch (value) {
    case 'ACCEPT':
      return '受理'
    case 'ASSIGN':
      return '指派'
    case 'TRANSFER':
      return '转交'
    case 'PROCESS':
      return '处理'
    case 'WAIT':
      return '等待'
    case 'COMPLETE':
      return '完成'
    case 'REOPEN':
      return '重开'
    default:
      return value || '—'
  }
}
