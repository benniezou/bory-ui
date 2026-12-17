import type { TagType } from '@/utils/gad/common/display'

export type EligibilityRuleStatus = 'DRAFT' | 'ACTIVE' | 'INACTIVE'

export const ELIGIBILITY_RULE_STATUS_OPTIONS: Array<{ value: EligibilityRuleStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'ACTIVE', label: '启用' },
  { value: 'INACTIVE', label: '停用' }
]

export const ELIGIBILITY_RULE_CREATE_STATUS_OPTIONS: Array<{ value: EligibilityRuleStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'ACTIVE', label: '启用' }
]

export function eligibilityRuleStatusLabel(value?: string | null): string {
  return ELIGIBILITY_RULE_STATUS_OPTIONS.find((item: { value: EligibilityRuleStatus; label: string }) => item.value === value)?.label ?? (value ?? '-')
}

export function eligibilityRuleStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'INACTIVE') return 'warning'
  return 'info'
}

export interface EligibilityRuleQuery {
  companyId: string
  pageNum: number
  pageSize: number
  status?: string
  canteenId?: string
  mealPeriodId?: string
  keyword?: string
}

export interface EligibilityRuleVO {
  id: string
  companyId: string
  ruleCode: string
  ruleName: string
  employeeType: string | null
  departmentId: string | null
  mealPeriodId: string | null
  canteenId: string | null
  dailyLimit: number | null
  effectiveFrom: string | null
  effectiveTo: string | null
  status: string
  remark: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface EligibilityRuleUpsertPayload {
  companyId: string
  ruleCode: string
  ruleName: string
  employeeType?: string | null
  departmentId?: string | null
  mealPeriodId?: string | null
  canteenId?: string | null
  dailyLimit?: number | null
  effectiveFrom: string
  effectiveTo?: string | null
  status?: string | null
  remark?: string | null
  changeReason?: string | null
}
