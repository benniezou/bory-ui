import type { TagType } from '@/utils/gad/common/display'

/** GAD-09 行政事务 - 用印申请类型契约（对应 `/gad/affair/seal-application`）。 */

export type SealApplicationStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'RETURNED'
  | 'USED'
  | 'CANCELLED'
export type SealReviewDecision = 'APPROVED' | 'REJECTED' | 'RETURNED'
export type SealDocumentType = 'CONTRACT' | 'AGREEMENT' | 'LETTER' | 'CERTIFICATE' | 'OTHER'
export type SealUsageResult = 'COMPLETED' | 'VOID' | 'ABNORMAL'

export interface SealApplicationQuery {
  companyId: string
  pageNum: number
  pageSize: number
  applicationStatus?: string
  sealId?: string
  applicantId?: string
  keyword?: string
  expectedUseAtFrom?: string
  expectedUseAtTo?: string
}

export interface SealApplicationUpsertPayload {
  companyId: string
  sealId: string
  departmentId?: string | null
  documentTitle: string
  documentType?: string | null
  documentCount?: number | null
  sealCount?: number | null
  usagePurpose: string
  externalParty?: string | null
  expectedUseAt?: string | null
  remark?: string | null
}

export interface SealApplicationReviewPayload {
  decision: string
  comment?: string | null
}

export interface SealApplicationActionPayload {
  reason?: string | null
  comment?: string | null
  remark?: string | null
}

export interface SealApplicationUsePayload {
  actualDocumentCount?: number | null
  actualSealCount?: number | null
  usedAt?: string | null
  usageResult?: string | null
  usageRemark?: string | null
  usageLocationId?: string | null
  witnessedBy?: string | null
  documentFileRelationId?: string | null
}

export interface SealApplicationVO {
  id: string
  companyId: string
  sealApplicationNo?: string | null
  sealId?: string | null
  applicantId?: string | null
  applicantName?: string | null
  departmentId?: string | null
  documentTitle?: string | null
  documentType?: string | null
  documentCount?: number | null
  sealCount?: number | null
  usagePurpose?: string | null
  externalParty?: string | null
  expectedUseAt?: string | null
  applicationStatus?: string | null
  reviewResult?: string | null
  reviewComment?: string | null
  reviewedBy?: string | null
  reviewedAt?: string | null
  applicantConfirmedAt?: string | null
  remark?: string | null
  createdBy?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface SealUsageRecordVO {
  id: string
  companyId?: string | null
  usageNo?: string | null
  applicationId?: string | null
  sealId?: string | null
  documentTitle?: string | null
  actualDocumentCount?: number | null
  actualSealCount?: number | null
  usedBy?: string | null
  witnessedBy?: string | null
  usedAt?: string | null
  usageLocationId?: string | null
  documentFileRelationId?: string | null
  usageResult?: string | null
  usageRemark?: string | null
  createdAt?: string | null
}

export interface SealApplicationDetailVO extends SealApplicationVO {
  usages?: SealUsageRecordVO[] | null
}

export const SEAL_APPLICATION_STATUS_OPTIONS: Array<{ value: SealApplicationStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'SUBMITTED', label: '已提交' },
  { value: 'APPROVED', label: '已批准' },
  { value: 'REJECTED', label: '已驳回' },
  { value: 'RETURNED', label: '已退回' },
  { value: 'USED', label: '已用印' },
  { value: 'CANCELLED', label: '已取消' }
]

export const SEAL_REVIEW_DECISION_OPTIONS: Array<{ value: SealReviewDecision; label: string }> = [
  { value: 'APPROVED', label: '批准' },
  { value: 'REJECTED', label: '驳回' },
  { value: 'RETURNED', label: '退回' }
]

export const SEAL_DOCUMENT_TYPE_OPTIONS: Array<{ value: SealDocumentType; label: string }> = [
  { value: 'CONTRACT', label: '合同' },
  { value: 'AGREEMENT', label: '协议' },
  { value: 'LETTER', label: '函件' },
  { value: 'CERTIFICATE', label: '证明' },
  { value: 'OTHER', label: '其他' }
]

export const SEAL_USAGE_RESULT_OPTIONS: Array<{ value: SealUsageResult; label: string }> = [
  { value: 'COMPLETED', label: '正常完成' },
  { value: 'VOID', label: '作废' },
  { value: 'ABNORMAL', label: '异常' }
]

export const SEAL_APPLICATION_EDITABLE_STATUSES: string[] = ['DRAFT', 'RETURNED']
export const SEAL_APPLICATION_SUBMITTABLE_STATUSES: string[] = ['DRAFT', 'RETURNED']
export const SEAL_APPLICATION_CANCELLABLE_STATUSES: string[] = ['DRAFT', 'SUBMITTED', 'APPROVED', 'RETURNED']

export function sealApplicationStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = SEAL_APPLICATION_STATUS_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function sealApplicationStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'DRAFT':
      return 'info'
    case 'SUBMITTED':
      return 'warning'
    case 'APPROVED':
      return 'success'
    case 'REJECTED':
    case 'CANCELLED':
      return 'danger'
    case 'RETURNED':
      return 'warning'
    case 'USED':
      return 'success'
    default:
      return 'info'
  }
}

export function sealDocumentTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = SEAL_DOCUMENT_TYPE_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function sealUsageResultLabel(value?: string | null): string {
  if (!value) return '—'
  const found = SEAL_USAGE_RESULT_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function sealUsageResultTagType(value?: string | null): TagType {
  if (value === 'COMPLETED') return 'success'
  if (value === 'ABNORMAL') return 'danger'
  if (value === 'VOID') return 'info'
  return 'info'
}
