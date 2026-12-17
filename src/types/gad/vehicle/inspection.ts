import type { TagType } from '@/utils/gad/common/display'

export type Id = string

export type VehicleInspectionType = 'ANNUAL' | 'SAFETY' | 'EMISSION' | 'SPECIAL' | 'OTHER'

export type VehicleInspectionResult = 'PASS' | 'FAIL' | 'CONDITIONAL'

export type VehicleRectificationStatus = 'NOT_REQUIRED' | 'PENDING' | 'COMPLETED'

export interface VehicleInspectionQuery {
  pageNum: number
  pageSize: number
  companyId?: string
  siteId?: string
  vehicleId?: string
  inspectionType?: string
  inspectionResult?: string
  rectificationStatus?: string
  keyword?: string
}

export interface VehicleInspectionVO {
  id: Id
  companyId?: string | null
  siteId?: string | null
  vehicleId?: string | null
  inspectionType?: VehicleInspectionType | string | null
  inspectionDate?: string | null
  nextInspectionDate?: string | null
  inspectionOrg?: string | null
  inspectionResult?: VehicleInspectionResult | string | null
  inspectionFee?: number | string | null
  currencyCode?: string | null
  defectDescription?: string | null
  rectificationStatus?: VehicleRectificationStatus | string | null
  fileRelationId?: string | null
  operatorId?: string | null
  createdAt?: string | null
}

export interface VehicleInspectionCreatePayload {
  companyId: Id
  siteId: Id
  vehicleId: Id
  inspectionType: VehicleInspectionType
  inspectionDate: string
  nextInspectionDate?: string | null
  inspectionOrg?: string | null
  inspectionResult: VehicleInspectionResult
  inspectionFee?: number | null
  currencyCode?: string | null
  defectDescription?: string | null
  rectificationStatus?: VehicleRectificationStatus | null
  fileRelationId?: Id | null
}

export interface VehicleInspectionRectifyPayload {
  companyId: Id
  remark?: string | null
  comment?: string | null
}

export const INSPECTION_TYPE_OPTIONS: Array<{ value: VehicleInspectionType; label: string }> = [
  { value: 'ANNUAL', label: '年检' },
  { value: 'SAFETY', label: '安全检验' },
  { value: 'EMISSION', label: '排放检验' },
  { value: 'SPECIAL', label: '专项检验' },
  { value: 'OTHER', label: '其他' }
]

export const INSPECTION_RESULT_OPTIONS: Array<{ value: VehicleInspectionResult; label: string }> = [
  { value: 'PASS', label: '合格' },
  { value: 'FAIL', label: '不合格' },
  { value: 'CONDITIONAL', label: '有条件合格' }
]

export const RECTIFICATION_STATUS_OPTIONS: Array<{
  value: VehicleRectificationStatus
  label: string
}> = [
  { value: 'NOT_REQUIRED', label: '无需整改' },
  { value: 'PENDING', label: '待整改' },
  { value: 'COMPLETED', label: '已完成整改' }
]

export function inspectionTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = INSPECTION_TYPE_OPTIONS.find(
    (item: { value: string; label: string }) => item.value === value
  )
  return found ? found.label : value
}

export function inspectionResultLabel(value?: string | null): string {
  if (!value) return '—'
  const found = INSPECTION_RESULT_OPTIONS.find(
    (item: { value: string; label: string }) => item.value === value
  )
  return found ? found.label : value
}

export function inspectionResultTagType(value?: string | null): TagType {
  if (value === 'PASS') return 'success'
  if (value === 'FAIL') return 'danger'
  if (value === 'CONDITIONAL') return 'warning'
  return 'info'
}

export function rectificationStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = RECTIFICATION_STATUS_OPTIONS.find(
    (item: { value: string; label: string }) => item.value === value
  )
  return found ? found.label : value
}

export function rectificationStatusTagType(value?: string | null): TagType {
  if (value === 'COMPLETED') return 'success'
  if (value === 'PENDING') return 'warning'
  if (value === 'NOT_REQUIRED') return 'info'
  return 'info'
}
