import type { TagType } from '@/utils/gad/common/display'

export type Id = string | number

export type VehicleDocumentType = 'REGISTRATION' | 'PERMIT' | 'OPERATION_CERT' | 'OTHER'
export type VehicleDocumentStatus = 'VALID' | 'EXPIRED' | 'REVOKED'

export interface VehicleDocumentQuery {
  companyId: string
  vehicleId?: string
  documentType?: VehicleDocumentType | ''
  documentStatus?: VehicleDocumentStatus | ''
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface VehicleDocumentVO {
  id: string
  companyId: string
  vehicleId: string
  documentType: string
  documentNo: string | null
  documentName: string
  issuingAuthority: string | null
  issueDate: string | null
  expiryDate: string | null
  documentStatus: string
  fileRelationId: string | null
  remark: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface VehicleDocumentUpsertPayload {
  companyId: string
  vehicleId: string
  documentType: VehicleDocumentType
  documentNo?: string | null
  documentName: string
  issuingAuthority?: string | null
  /** yyyy-MM-dd */
  issueDate?: string | null
  /** yyyy-MM-dd */
  expiryDate?: string | null
  fileRelationId?: string | null
  remark?: string | null
}

export interface VehicleDocumentStatusPayload {
  companyId: string
  targetStatus: VehicleDocumentStatus
  reason?: string | null
}

export const DOCUMENT_TYPE_LABELS: Record<VehicleDocumentType, string> = {
  REGISTRATION: '登记证书',
  PERMIT: '许可证',
  OPERATION_CERT: '营运证',
  OTHER: '其他'
}

export const DOCUMENT_TYPE_OPTIONS: Array<{ value: VehicleDocumentType; label: string }> = [
  { value: 'REGISTRATION', label: '登记证书' },
  { value: 'PERMIT', label: '许可证' },
  { value: 'OPERATION_CERT', label: '营运证' },
  { value: 'OTHER', label: '其他' }
]

export const DOCUMENT_STATUS_LABELS: Record<VehicleDocumentStatus, string> = {
  VALID: '有效',
  EXPIRED: '已过期',
  REVOKED: '已吊销'
}

export const DOCUMENT_STATUS_OPTIONS: Array<{ value: VehicleDocumentStatus; label: string }> = [
  { value: 'VALID', label: '有效' },
  { value: 'EXPIRED', label: '已过期' },
  { value: 'REVOKED', label: '已吊销' }
]

export function documentTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return DOCUMENT_TYPE_LABELS[value as VehicleDocumentType] ?? value
}

export function documentStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return DOCUMENT_STATUS_LABELS[value as VehicleDocumentStatus] ?? value
}

export function documentStatusTagType(value?: string | null): TagType {
  if (value === 'VALID') return 'success'
  if (value === 'EXPIRED') return 'warning'
  if (value === 'REVOKED') return 'danger'
  return 'info'
}

/** 状态机允许的目标状态：VALID ⇄ EXPIRED，VALID/EXPIRED → REVOKED（终态） */
export function allowedDocumentTargets(current?: string | null): VehicleDocumentStatus[] {
  if (current === 'VALID') return ['EXPIRED', 'REVOKED']
  if (current === 'EXPIRED') return ['VALID', 'REVOKED']
  return []
}
