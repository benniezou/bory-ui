import type { TagType } from '@/utils/gad/common/display'

export type EligibilityStatus = 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'EXPIRED' | 'REVOKED'
export type EligibilitySourceType = 'MANUAL' | 'HR_EVENT' | 'IMPORT'

export const ELIGIBILITY_STATUS_OPTIONS: Array<{ value: EligibilityStatus; label: string }> = [
  { value: 'PENDING', label: '待确认' },
  { value: 'ACTIVE', label: '生效' },
  { value: 'SUSPENDED', label: '暂停' },
  { value: 'EXPIRED', label: '已过期' },
  { value: 'REVOKED', label: '已撤销' }
]

export const ELIGIBILITY_SOURCE_TYPE_OPTIONS: Array<{ value: EligibilitySourceType; label: string }> = [
  { value: 'MANUAL', label: '手工录入' },
  { value: 'HR_EVENT', label: '人事事件' },
  { value: 'IMPORT', label: '批量导入' }
]

export function eligibilityStatusLabel(value?: string | null): string {
  return ELIGIBILITY_STATUS_OPTIONS.find((item: { value: EligibilityStatus; label: string }) => item.value === value)?.label ?? (value ?? '-')
}

export function eligibilityStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'PENDING') return 'warning'
  if (value === 'SUSPENDED') return 'warning'
  if (value === 'REVOKED') return 'danger'
  return 'info'
}

export function eligibilitySourceTypeLabel(value?: string | null): string {
  return ELIGIBILITY_SOURCE_TYPE_OPTIONS.find((item: { value: EligibilitySourceType; label: string }) => item.value === value)?.label ?? (value ?? '-')
}

export interface EmployeeEligibilityQuery {
  companyId: string
  pageNum: number
  pageSize: number
  employeeId?: string
  canteenId?: string
  mealPeriodId?: string
  eligibilityStatus?: string
  sourceType?: string
  keyword?: string
}

export interface EmployeeEligibilityVO {
  id: string
  companyId: string
  employeeId: string
  employeeName: string | null
  departmentId: string | null
  departmentName: string | null
  eligibilityRuleId: string | null
  canteenId: string | null
  mealPeriodId: string | null
  validFrom: string | null
  validTo: string | null
  eligibilityStatus: string
  sourceType: string | null
  sourceReference: string | null
  confirmedBy: string | null
  confirmedAt: string | null
  createdBy?: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface EmployeeEligibilityUpsertPayload {
  companyId: string
  employeeId: string
  employeeName: string
  departmentId?: string | null
  departmentName?: string | null
  eligibilityRuleId?: string | null
  canteenId?: string | null
  mealPeriodId?: string | null
  validFrom: string
  validTo?: string | null
  eligibilityStatus?: string | null
  sourceType?: string | null
  sourceReference?: string | null
  changeReason?: string | null
}

export interface EligibilityConfirmPayload {
  reason?: string | null
}
