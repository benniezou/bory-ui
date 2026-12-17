import type { TagType } from '@/utils/gad/common/display'

export type CanteenSubsidyMethod = 'FIXED_AMOUNT' | 'RATE' | 'FULL_SUBSIDY'
export type CanteenSubsidyRuleStatus = 'DRAFT' | 'ACTIVE' | 'INACTIVE'

export interface CanteenSubsidyRuleQuery {
  pageNum: number
  pageSize: number
  companyId?: string
  employeeType?: string
  departmentId?: string
  mealPeriodId?: string
  subsidyMethod?: string
  status?: string
  keyword?: string
}

export interface CanteenSubsidyRuleVO {
  id: string
  companyId?: string | null
  subsidyCode: string
  subsidyName: string
  employeeType?: string | null
  departmentId?: string | null
  mealPeriodId?: string | null
  subsidyMethod: string
  subsidyAmount?: string | null
  subsidyRate?: string | null
  maxSubsidyAmount?: string | null
  currencyCode: string
  effectiveFrom: string
  effectiveTo?: string | null
  status: string
  createdBy?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface CanteenSubsidyRuleUpsertPayload {
  companyId: string
  subsidyCode: string
  subsidyName: string
  employeeType?: string | null
  departmentId?: string | null
  mealPeriodId?: string | null
  subsidyMethod: CanteenSubsidyMethod
  subsidyAmount?: number | string | null
  subsidyRate?: number | string | null
  maxSubsidyAmount?: number | string | null
  currencyCode: string
  effectiveFrom: string
  effectiveTo?: string | null
  status?: CanteenSubsidyRuleStatus | null
  changeReason?: string | null
}

export interface CanteenSubsidyRuleStatusPayload {
  companyId: string
  targetStatus: CanteenSubsidyRuleStatus
  reason?: string
  changeReason?: string
}

export const CANTEEN_SUBSIDY_METHOD_OPTIONS: Array<{ value: CanteenSubsidyMethod; label: string }> = [
  { value: 'FIXED_AMOUNT', label: '固定金额' },
  { value: 'RATE', label: '按比例补贴' },
  { value: 'FULL_SUBSIDY', label: '全额补贴' }
]

export const CANTEEN_SUBSIDY_RULE_STATUS_OPTIONS: Array<{
  value: CanteenSubsidyRuleStatus
  label: string
}> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'ACTIVE', label: '生效' },
  { value: 'INACTIVE', label: '停用' }
]

export const CANTEEN_SUBSIDY_RULE_STATUS_TRANSITIONS: Record<CanteenSubsidyRuleStatus, CanteenSubsidyRuleStatus[]> = {
  DRAFT: ['ACTIVE', 'INACTIVE'],
  ACTIVE: ['INACTIVE'],
  INACTIVE: ['ACTIVE']
}

export function subsidyMethodLabel(value?: string | null): string {
  if (!value) return '—'
  const found = CANTEEN_SUBSIDY_METHOD_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function subsidyRuleStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = CANTEEN_SUBSIDY_RULE_STATUS_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function subsidyRuleStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'INACTIVE') return 'warning'
  return 'info'
}

export function subsidyRuleStatusTransitions(status?: string | null): CanteenSubsidyRuleStatus[] {
  if (!status) return []
  return CANTEEN_SUBSIDY_RULE_STATUS_TRANSITIONS[status as CanteenSubsidyRuleStatus] ?? []
}
