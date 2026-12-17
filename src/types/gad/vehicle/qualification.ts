import type { TagType } from '@/utils/gad/common/display'

export type Id = string

export type QualificationType = 'DRIVING_LICENSE' | 'FORKLIFT_CERT' | 'OTHER'

export type QualificationStatus = 'VALID' | 'EXPIRED' | 'REVOKED' | 'SUSPENDED'

export interface QualificationQuery {
  pageNum: number
  pageSize: number
  companyId?: string
  driverId?: string
  qualificationType?: string
  qualificationStatus?: string
  keyword?: string
}

export interface QualificationVO {
  id: Id
  companyId?: string | null
  driverId?: string | null
  qualificationType?: QualificationType | string | null
  qualificationNo?: string | null
  qualificationLevel?: string | null
  issuingAuthority?: string | null
  issueDate?: string | null
  expiryDate?: string | null
  qualificationStatus?: QualificationStatus | string | null
  fileRelationId?: string | null
  verifiedBy?: string | null
  verifiedAt?: string | null
  remark?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface QualificationUpsertPayload {
  companyId: Id
  driverId: Id
  qualificationType: QualificationType
  qualificationNo: string
  qualificationLevel?: string | null
  issuingAuthority?: string | null
  issueDate?: string | null
  expiryDate?: string | null
  fileRelationId?: Id | null
  remark?: string | null
}

export interface QualificationStatusPayload {
  companyId: Id
  targetStatus: QualificationStatus
  reason?: string | null
  comment?: string | null
}

export const QUALIFICATION_TYPE_OPTIONS: Array<{ value: QualificationType; label: string }> = [
  { value: 'DRIVING_LICENSE', label: '驾驶证' },
  { value: 'FORKLIFT_CERT', label: '叉车证' },
  { value: 'OTHER', label: '其他' }
]

export const QUALIFICATION_STATUS_OPTIONS: Array<{ value: QualificationStatus; label: string }> = [
  { value: 'VALID', label: '有效' },
  { value: 'EXPIRED', label: '已过期' },
  { value: 'REVOKED', label: '已吊销' },
  { value: 'SUSPENDED', label: '已暂停' }
]

export function qualificationTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = QUALIFICATION_TYPE_OPTIONS.find(
    (item: { value: string; label: string }) => item.value === value
  )
  return found ? found.label : value
}

export function qualificationStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = QUALIFICATION_STATUS_OPTIONS.find(
    (item: { value: string; label: string }) => item.value === value
  )
  return found ? found.label : value
}

export function qualificationStatusTagType(value?: string | null): TagType {
  if (value === 'VALID') return 'success'
  if (value === 'EXPIRED') return 'info'
  if (value === 'SUSPENDED') return 'warning'
  if (value === 'REVOKED') return 'danger'
  return 'info'
}

export function qualificationNextStatusOptions(
  current?: string | null
): Array<{ value: QualificationStatus; label: string }> {
  if (current === 'VALID') {
    return QUALIFICATION_STATUS_OPTIONS.filter(
      (item: { value: QualificationStatus; label: string }) =>
        item.value === 'EXPIRED' || item.value === 'REVOKED' || item.value === 'SUSPENDED'
    )
  }
  if (current === 'EXPIRED' || current === 'SUSPENDED') {
    return QUALIFICATION_STATUS_OPTIONS.filter(
      (item: { value: QualificationStatus; label: string }) =>
        item.value === 'VALID' || item.value === 'REVOKED'
    )
  }
  return []
}
