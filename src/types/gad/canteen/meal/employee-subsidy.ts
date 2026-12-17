import type { TagType } from '@/utils/gad/common/display'

export type CanteenEmployeeSubsidyStatus = 'ACTIVE' | 'SUSPENDED' | 'EXPIRED' | 'REVOKED'
export type CanteenEmployeeSubsidySourceType = 'MANUAL' | 'HR_EVENT' | 'IMPORT'

export interface CanteenEmployeeSubsidyQuery {
  pageNum: number
  pageSize: number
  companyId?: string
  employeeId?: string
  subsidyRuleId?: string
  subsidyStatus?: string
  sourceType?: string
  keyword?: string
}

export interface CanteenEmployeeSubsidyVO {
  id: string
  companyId?: string | null
  employeeId: string
  employeeName: string
  subsidyRuleId: string
  validFrom: string
  validTo?: string | null
  subsidyStatus: string
  sourceType: string
  confirmedBy?: string | null
  confirmedAt?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface CanteenEmployeeSubsidyUpsertPayload {
  companyId: string
  employeeId: string
  employeeName: string
  subsidyRuleId: string
  validFrom: string
  validTo?: string | null
  subsidyStatus?: CanteenEmployeeSubsidyStatus | null
  sourceType?: CanteenEmployeeSubsidySourceType | null
  confirmedBy?: string | null
  changeReason?: string | null
}

export interface CanteenEmployeeSubsidyConfirmPayload {
  companyId: string
  reason?: string
  changeReason?: string
}

export interface CanteenEmployeeSubsidyStatusPayload {
  companyId: string
  targetStatus: CanteenEmployeeSubsidyStatus
  reason?: string
  changeReason?: string
}

export const CANTEEN_EMPLOYEE_SUBSIDY_STATUS_OPTIONS: Array<{
  value: CanteenEmployeeSubsidyStatus
  label: string
}> = [
  { value: 'ACTIVE', label: '生效' },
  { value: 'SUSPENDED', label: '暂停' },
  { value: 'EXPIRED', label: '失效' },
  { value: 'REVOKED', label: '作废' }
]

export const CANTEEN_EMPLOYEE_SUBSIDY_SOURCE_OPTIONS: Array<{
  value: CanteenEmployeeSubsidySourceType
  label: string
}> = [
  { value: 'MANUAL', label: '手工维护' },
  { value: 'HR_EVENT', label: '人事事件' },
  { value: 'IMPORT', label: '批量导入' }
]

export const CANTEEN_EMPLOYEE_SUBSIDY_STATUS_TRANSITIONS: Record<
  CanteenEmployeeSubsidyStatus,
  CanteenEmployeeSubsidyStatus[]
> = {
  ACTIVE: ['SUSPENDED', 'EXPIRED', 'REVOKED'],
  SUSPENDED: ['ACTIVE', 'EXPIRED', 'REVOKED'],
  EXPIRED: [],
  REVOKED: []
}

export function employeeSubsidyStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = CANTEEN_EMPLOYEE_SUBSIDY_STATUS_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function employeeSubsidySourceLabel(value?: string | null): string {
  if (!value) return '—'
  const found = CANTEEN_EMPLOYEE_SUBSIDY_SOURCE_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function employeeSubsidyStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'SUSPENDED') return 'warning'
  if (value === 'REVOKED') return 'danger'
  return 'info'
}

export function employeeSubsidyStatusTransitions(
  status?: string | null
): CanteenEmployeeSubsidyStatus[] {
  if (!status) return []
  return (
    CANTEEN_EMPLOYEE_SUBSIDY_STATUS_TRANSITIONS[status as CanteenEmployeeSubsidyStatus] ?? []
  )
}
