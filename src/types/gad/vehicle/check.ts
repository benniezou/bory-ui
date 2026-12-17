import type { TagType } from '@/utils/gad/common/display'

export type Id = string | number

export type VehicleCheckType = 'PRE_USE' | 'DAILY' | 'PERIODIC' | 'RETURN' | 'OTHER'
export type VehicleCheckResult = 'PASS' | 'FAIL' | 'CONDITIONAL'

export interface VehicleCheckQuery {
  companyId: string
  siteId?: string
  vehicleId?: string
  checkType?: VehicleCheckType | ''
  checkResult?: VehicleCheckResult | ''
  checkerId?: string
  /** yyyy-MM-dd HH:mm:ss */
  dateFrom?: string
  /** yyyy-MM-dd HH:mm:ss */
  dateTo?: string
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface VehicleCheckRecordVO {
  id: string
  companyId: string
  siteId: string
  vehicleId: string
  checkNo: string
  checkType: string
  checkAt: string | null
  checkerId: string | null
  checkerName: string | null
  mileageReading: string | null
  operatingHours: string | null
  checkResult: string
  defectCount: number | null
  vehicleRestricted: number | null
  remark: string | null
  confirmedBy: string | null
  confirmedAt: string | null
  createdAt: string | null
}

export interface VehicleCheckCreatePayload {
  companyId: string
  siteId: string
  vehicleId: string
  checkType: VehicleCheckType
  /** yyyy-MM-dd HH:mm:ss */
  checkAt: string
  checkerId: string
  checkerName: string
  mileageReading?: number | null
  operatingHours?: number | null
  checkResult: VehicleCheckResult
  defectCount?: number | null
  vehicleRestricted?: number | null
  remark?: string | null
}

export const CHECK_TYPE_LABELS: Record<VehicleCheckType, string> = {
  PRE_USE: '出车前检查',
  DAILY: '日常检查',
  PERIODIC: '定期检查',
  RETURN: '归场检查',
  OTHER: '其他'
}

export const CHECK_TYPE_OPTIONS: Array<{ value: VehicleCheckType; label: string }> = [
  { value: 'PRE_USE', label: '出车前检查' },
  { value: 'DAILY', label: '日常检查' },
  { value: 'PERIODIC', label: '定期检查' },
  { value: 'RETURN', label: '归场检查' },
  { value: 'OTHER', label: '其他' }
]

export const CHECK_RESULT_LABELS: Record<VehicleCheckResult, string> = {
  PASS: '合格',
  FAIL: '不合格',
  CONDITIONAL: '有条件合格'
}

export const CHECK_RESULT_OPTIONS: Array<{ value: VehicleCheckResult; label: string }> = [
  { value: 'PASS', label: '合格' },
  { value: 'FAIL', label: '不合格' },
  { value: 'CONDITIONAL', label: '有条件合格' }
]

export const VEHICLE_RESTRICTED_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: '否' },
  { value: 1, label: '是（限制使用）' }
]

export function checkTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return CHECK_TYPE_LABELS[value as VehicleCheckType] ?? value
}

export function checkResultLabel(value?: string | null): string {
  if (!value) return '—'
  return CHECK_RESULT_LABELS[value as VehicleCheckResult] ?? value
}

export function checkResultTagType(value?: string | null): TagType {
  if (value === 'PASS') return 'success'
  if (value === 'CONDITIONAL') return 'warning'
  if (value === 'FAIL') return 'danger'
  return 'info'
}

export function vehicleRestrictedLabel(value?: number | null): string {
  if (value === null || value === undefined) return '—'
  return value === 1 ? '限制使用' : '正常'
}
