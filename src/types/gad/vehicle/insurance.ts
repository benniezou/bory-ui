import type { TagType } from '@/utils/gad/common/display'

export type Id = string

export type VehicleInsuranceType = 'COMPULSORY' | 'COMMERCIAL' | 'THIRD_PARTY' | 'OTHER'

export type VehicleInsuranceStatus = 'ACTIVE' | 'EXPIRED' | 'CANCELLED'

export interface VehicleInsuranceQuery {
  pageNum: number
  pageSize: number
  companyId?: string
  vehicleId?: string
  insuranceType?: string
  insuranceStatus?: string
  keyword?: string
}

export interface VehicleInsuranceVO {
  id: Id
  companyId?: string | null
  vehicleId?: string | null
  insuranceType?: VehicleInsuranceType | string | null
  insuranceCompany?: string | null
  policyNo?: string | null
  insuredAmount?: number | string | null
  premiumAmount?: number | string | null
  currencyCode?: string | null
  effectiveFrom?: string | null
  effectiveTo?: string | null
  insuranceStatus?: VehicleInsuranceStatus | string | null
  fileRelationId?: string | null
  remark?: string | null
  createdBy?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface VehicleInsuranceUpsertPayload {
  companyId: Id
  vehicleId: Id
  insuranceType: VehicleInsuranceType
  insuranceCompany: string
  policyNo: string
  insuredAmount?: number | null
  premiumAmount?: number | null
  currencyCode?: string | null
  effectiveFrom: string
  effectiveTo: string
  fileRelationId?: Id | null
  remark?: string | null
}

export interface VehicleInsuranceActionPayload {
  companyId: Id
  reason?: string | null
  comment?: string | null
  remark?: string | null
}

export const INSURANCE_TYPE_OPTIONS: Array<{ value: VehicleInsuranceType; label: string }> = [
  { value: 'COMPULSORY', label: '交强险' },
  { value: 'COMMERCIAL', label: '商业险' },
  { value: 'THIRD_PARTY', label: '第三者责任险' },
  { value: 'OTHER', label: '其他' }
]

export const INSURANCE_STATUS_OPTIONS: Array<{ value: VehicleInsuranceStatus; label: string }> = [
  { value: 'ACTIVE', label: '生效中' },
  { value: 'EXPIRED', label: '已过期' },
  { value: 'CANCELLED', label: '已取消' }
]

export function insuranceTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = INSURANCE_TYPE_OPTIONS.find(
    (item: { value: string; label: string }) => item.value === value
  )
  return found ? found.label : value
}

export function insuranceStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = INSURANCE_STATUS_OPTIONS.find(
    (item: { value: string; label: string }) => item.value === value
  )
  return found ? found.label : value
}

export function insuranceStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'EXPIRED') return 'warning'
  if (value === 'CANCELLED') return 'danger'
  return 'info'
}
