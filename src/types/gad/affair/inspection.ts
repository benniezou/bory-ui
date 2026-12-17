import type { TagType } from '@/utils/gad/common/display'

/** GAD-09 行政事务 - 行政巡检类型契约（对应 `/gad/affair/inspection`）。 */

export type InspectionPlanStatus = 'DRAFT' | 'ACTIVE' | 'SUSPENDED' | 'CLOSED'
export type InspectionType = 'OFFICE_ENVIRONMENT' | 'CLEANLINESS' | 'SAFETY' | 'PUBLIC_AREA' | 'OTHER'
export type InspectionFrequency = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'AD_HOC'
export type InspectionItemResultType = 'PASS_FAIL' | 'YES_NO' | 'NUMBER' | 'TEXT'
export type InspectionFailureSeverity = 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL'
export type InspectionItemStatus = 'ACTIVE' | 'INACTIVE'
export type InspectionResultStatus = 'PASS' | 'FAIL' | 'NOT_APPLICABLE'
export type InspectionRecordStatus = 'DRAFT' | 'COMPLETED' | 'CANCELLED'
export type InspectionResult = 'PASS' | 'FAIL' | 'CONDITIONAL'
export type InspectionRectificationStatus = 'OPEN' | 'PROCESSING' | 'WAITING_RECHECK' | 'COMPLETED' | 'CANCELLED'
export type InspectionRecheckDecision = 'PASS' | 'FAIL'

export interface InspectionPlanQuery {
  companyId: string
  pageNum: number
  pageSize: number
  inspectionType?: string
  planStatus?: string
  frequencyType?: string
  keyword?: string
}

export interface InspectionPlanUpsertPayload {
  companyId: string
  siteId?: string | null
  planCode: string
  planName: string
  inspectionType: string
  locationId?: string | null
  frequencyType?: string | null
  responsibleDepartmentId?: string | null
  responsibleEmployeeId?: string | null
  effectiveFrom?: string | null
  effectiveTo?: string | null
  remark?: string | null
}

export interface InspectionPlanVO {
  id: string
  companyId: string
  siteId?: string | null
  planCode?: string | null
  planName?: string | null
  inspectionType?: string | null
  locationId?: string | null
  frequencyType?: string | null
  responsibleDepartmentId?: string | null
  responsibleEmployeeId?: string | null
  effectiveFrom?: string | null
  effectiveTo?: string | null
  planStatus?: string | null
  remark?: string | null
  createdBy?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface InspectionItemInputPayload {
  itemCode: string
  itemName: string
  itemDescription?: string | null
  resultType?: string | null
  requiredFlag?: number | null
  failureSeverity?: string | null
  sortOrder?: number | null
}

export interface InspectionItemsReplacePayload {
  companyId: string
  items: InspectionItemInputPayload[]
}

export interface InspectionItemVO {
  id: string
  planId?: string | null
  itemCode?: string | null
  itemName?: string | null
  itemDescription?: string | null
  resultType?: string | null
  requiredFlag?: number | null
  failureSeverity?: string | null
  sortOrder?: number | null
  status?: string | null
  createdAt?: string | null
}

export interface InspectionRecordQuery {
  companyId: string
  pageNum: number
  pageSize: number
  planId?: string
  recordStatus?: string
  inspectionResult?: string
  inspectionType?: string
  locationId?: string
  inspectorId?: string
  keyword?: string
  inspectionFrom?: string
  inspectionTo?: string
}

export interface InspectionResultInputPayload {
  inspectionItemId?: string | null
  itemNameSnapshot?: string | null
  resultValue?: string | null
  resultStatus: string
  problemDescription?: string | null
  rectificationRequired?: number | null
  fileRelationId?: string | null
}

export interface InspectionRecordUpsertPayload {
  companyId: string
  planId?: string | null
  inspectionType?: string | null
  locationId?: string | null
  locationSnapshot?: string | null
  inspectionAt?: string | null
  summary?: string | null
  results: InspectionResultInputPayload[]
}

export interface InspectionRecordActionPayload {
  reason?: string | null
  comment?: string | null
  remark?: string | null
}

export interface InspectionRecordVO {
  id: string
  companyId: string
  inspectionNo?: string | null
  planId?: string | null
  inspectionType?: string | null
  locationId?: string | null
  locationSnapshot?: string | null
  inspectorId?: string | null
  inspectorName?: string | null
  inspectionAt?: string | null
  inspectionResult?: string | null
  problemCount?: number | null
  recordStatus?: string | null
  summary?: string | null
  confirmedBy?: string | null
  confirmedAt?: string | null
  createdAt?: string | null
}

export interface InspectionResultVO {
  id: string
  inspectionRecordId?: string | null
  inspectionItemId?: string | null
  itemNameSnapshot?: string | null
  resultValue?: string | null
  resultStatus?: string | null
  problemDescription?: string | null
  rectificationRequired?: number | null
  fileRelationId?: string | null
  createdAt?: string | null
}

export interface InspectionRecordDetailVO extends InspectionRecordVO {
  results?: InspectionResultVO[] | null
}

export interface InspectionRectificationQuery {
  companyId: string
  pageNum: number
  pageSize: number
  rectificationStatus?: string
  responsibleEmployeeId?: string
  inspectionResultId?: string
  keyword?: string
  overdueOnly?: boolean
}

export interface InspectionRectificationVO {
  id: string
  companyId: string
  rectificationNo?: string | null
  inspectionResultId?: string | null
  rectificationDescription?: string | null
  responsibleDepartmentId?: string | null
  responsibleEmployeeId?: string | null
  expectedCompleteAt?: string | null
  rectificationStatus?: string | null
  completedAt?: string | null
  completionDescription?: string | null
  recheckedBy?: string | null
  recheckedAt?: string | null
  recheckResult?: string | null
  createdBy?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface InspectionRectificationProcessPayload {
  responsibleDepartmentId?: string | null
  responsibleEmployeeId?: string | null
  expectedCompleteAt?: string | null
}

export interface InspectionRectificationCompletePayload {
  completionDescription: string
}

export interface InspectionRectificationRecheckPayload {
  decision: string
  remark?: string | null
}

export interface InspectionRectificationCancelPayload {
  reason?: string | null
  comment?: string | null
  remark?: string | null
}

export const INSPECTION_PLAN_STATUS_OPTIONS: Array<{ value: InspectionPlanStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'ACTIVE', label: '启用' },
  { value: 'SUSPENDED', label: '暂停' },
  { value: 'CLOSED', label: '已关闭' }
]

export const INSPECTION_TYPE_OPTIONS: Array<{ value: InspectionType; label: string }> = [
  { value: 'OFFICE_ENVIRONMENT', label: '办公环境' },
  { value: 'CLEANLINESS', label: '清洁卫生' },
  { value: 'SAFETY', label: '安全' },
  { value: 'PUBLIC_AREA', label: '公共区域' },
  { value: 'OTHER', label: '其他' }
]

export const INSPECTION_FREQUENCY_OPTIONS: Array<{ value: InspectionFrequency; label: string }> = [
  { value: 'DAILY', label: '每日' },
  { value: 'WEEKLY', label: '每周' },
  { value: 'MONTHLY', label: '每月' },
  { value: 'QUARTERLY', label: '每季度' },
  { value: 'AD_HOC', label: '临时' }
]

export const INSPECTION_ITEM_RESULT_TYPE_OPTIONS: Array<{
  value: InspectionItemResultType
  label: string
}> = [
  { value: 'PASS_FAIL', label: '合格/不合格' },
  { value: 'YES_NO', label: '是/否' },
  { value: 'NUMBER', label: '数值' },
  { value: 'TEXT', label: '文本' }
]

export const INSPECTION_FAILURE_SEVERITY_OPTIONS: Array<{
  value: InspectionFailureSeverity
  label: string
}> = [
  { value: 'LOW', label: '低' },
  { value: 'NORMAL', label: '普通' },
  { value: 'HIGH', label: '高' },
  { value: 'CRITICAL', label: '严重' }
]

export const INSPECTION_RESULT_STATUS_OPTIONS: Array<{ value: InspectionResultStatus; label: string }> = [
  { value: 'PASS', label: '合格' },
  { value: 'FAIL', label: '不合格' },
  { value: 'NOT_APPLICABLE', label: '不适用' }
]

export const INSPECTION_RECORD_STATUS_OPTIONS: Array<{ value: InspectionRecordStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'CANCELLED', label: '已取消' }
]

export const INSPECTION_RESULT_OPTIONS: Array<{ value: InspectionResult; label: string }> = [
  { value: 'PASS', label: '合格' },
  { value: 'FAIL', label: '不合格' },
  { value: 'CONDITIONAL', label: '有条件合格' }
]

export const INSPECTION_RECTIFICATION_STATUS_OPTIONS: Array<{
  value: InspectionRectificationStatus
  label: string
}> = [
  { value: 'OPEN', label: '待处理' },
  { value: 'PROCESSING', label: '整改中' },
  { value: 'WAITING_RECHECK', label: '待复查' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'CANCELLED', label: '已取消' }
]

export const INSPECTION_RECHECK_DECISION_OPTIONS: Array<{
  value: InspectionRecheckDecision
  label: string
}> = [
  { value: 'PASS', label: '复查通过' },
  { value: 'FAIL', label: '复查不通过' }
]

export const INSPECTION_PLAN_EDITABLE_STATUSES: string[] = ['DRAFT', 'ACTIVE', 'SUSPENDED']

const INSPECTION_PLAN_NEXT_STATUSES: Record<string, InspectionPlanStatus[]> = {
  DRAFT: ['ACTIVE'],
  ACTIVE: ['SUSPENDED', 'CLOSED'],
  SUSPENDED: ['ACTIVE', 'CLOSED']
}

export function inspectionPlanNextStatuses(current?: string | null): InspectionPlanStatus[] {
  if (!current) return []
  return INSPECTION_PLAN_NEXT_STATUSES[current] ?? []
}

export function inspectionPlanStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = INSPECTION_PLAN_STATUS_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function inspectionPlanStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'DRAFT') return 'info'
  if (value === 'SUSPENDED') return 'warning'
  if (value === 'CLOSED') return 'danger'
  return 'info'
}

export function inspectionTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = INSPECTION_TYPE_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function inspectionFrequencyLabel(value?: string | null): string {
  if (!value) return '—'
  const found = INSPECTION_FREQUENCY_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function inspectionItemResultTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = INSPECTION_ITEM_RESULT_TYPE_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function inspectionFailureSeverityLabel(value?: string | null): string {
  if (!value) return '—'
  const found = INSPECTION_FAILURE_SEVERITY_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function inspectionFailureSeverityTagType(value?: string | null): TagType {
  if (value === 'CRITICAL' || value === 'HIGH') return 'danger'
  if (value === 'NORMAL') return 'warning'
  return 'info'
}

export function inspectionResultStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = INSPECTION_RESULT_STATUS_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function inspectionResultStatusTagType(value?: string | null): TagType {
  if (value === 'PASS') return 'success'
  if (value === 'FAIL') return 'danger'
  return 'info'
}

export function inspectionRecordStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = INSPECTION_RECORD_STATUS_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function inspectionRecordStatusTagType(value?: string | null): TagType {
  if (value === 'COMPLETED') return 'success'
  if (value === 'DRAFT') return 'info'
  if (value === 'CANCELLED') return 'danger'
  return 'info'
}

export function inspectionResultLabel(value?: string | null): string {
  if (!value) return '—'
  const found = INSPECTION_RESULT_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function inspectionResultTagType(value?: string | null): TagType {
  if (value === 'PASS') return 'success'
  if (value === 'FAIL') return 'danger'
  if (value === 'CONDITIONAL') return 'warning'
  return 'info'
}

export function inspectionRectificationStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = INSPECTION_RECTIFICATION_STATUS_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function inspectionRectificationStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'OPEN':
      return 'danger'
    case 'PROCESSING':
      return 'warning'
    case 'WAITING_RECHECK':
      return 'warning'
    case 'COMPLETED':
      return 'success'
    case 'CANCELLED':
      return 'info'
    default:
      return 'info'
  }
}
