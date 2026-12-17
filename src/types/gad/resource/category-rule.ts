import type { TagType } from '@/utils/gad/common/display'

/**
 * GAD-03 资源分类规则类型（`/gad/resource/category-rule`）。
 */

export type CategoryRuleType =
  | 'LIFECYCLE'
  | 'ALLOCATION'
  | 'BOOKING'
  | 'LOAN'
  | 'MAINTENANCE'
  | 'INSPECTION'
  | 'WARNING'

export type CategoryRuleScopeType = 'GROUP' | 'COMPANY' | 'CATEGORY'
export type CategoryRuleStatus = 'DRAFT' | 'ACTIVE' | 'DISABLED'
export type CategoryRulePriorityLevel =
  | 'GROUP_MANDATORY'
  | 'GROUP_DEFAULT'
  | 'COMPANY_OVERRIDE'
  | 'CATEGORY_EXTRA'
  | 'CATEGORY'

export interface CategoryRuleQuery {
  pageNum: number
  pageSize: number
  categoryId?: string
  ruleType?: string
  scopeType?: string
  status?: string
  companyId?: string
  keyword?: string
}

export interface CategoryRuleVO {
  id: string
  categoryId?: string | null
  ruleType?: CategoryRuleType | string | null
  ruleCode: string
  ruleName: string
  scopeType?: CategoryRuleScopeType | string | null
  companyId?: string | null
  priorityLevel?: CategoryRulePriorityLevel | string | null
  ruleConfig?: string | null
  versionNo?: number | null
  effectiveFrom?: string | null
  effectiveTo?: string | null
  status?: CategoryRuleStatus | string | null
  createdBy?: string | null
  createdAt?: string | null
  updatedBy?: string | null
  updatedAt?: string | null
}

export interface CategoryRuleHistoryVO {
  id: string
  ruleId?: string | null
  categoryId?: string | null
  versionNo?: number | null
  beforeConfig?: string | null
  afterConfig?: string | null
  impactSnapshot?: string | null
  changeReason?: string | null
  operatorId?: string | null
  operatedAt?: string | null
  reviewerId?: string | null
  reviewedAt?: string | null
  reviewResult?: string | null
  reviewComment?: string | null
  createdAt?: string | null
}

export interface CategoryRuleUpsertPayload {
  categoryId?: string | null
  ruleType: string
  ruleCode: string
  ruleName: string
  scopeType: CategoryRuleScopeType
  companyId?: string | null
  priorityLevel?: string | null
  ruleConfig: string
  effectiveFrom?: string | null
  effectiveTo?: string | null
  changeReason?: string | null
  impactSnapshot?: string | null
}

export interface CategoryRuleStatusPayload {
  targetStatus: CategoryRuleStatus
  changeReason: string
  impactSnapshot?: string | null
}

export const CATEGORY_RULE_TYPE_OPTIONS: Array<{ value: CategoryRuleType; label: string }> = [
  { value: 'LIFECYCLE', label: '生命周期规则' },
  { value: 'ALLOCATION', label: '分配规则' },
  { value: 'BOOKING', label: '预约规则' },
  { value: 'LOAN', label: '领用借用规则' },
  { value: 'MAINTENANCE', label: '维保规则' },
  { value: 'INSPECTION', label: '巡检规则' },
  { value: 'WARNING', label: '预警规则' }
]

export const CATEGORY_RULE_SCOPE_OPTIONS: Array<{ value: CategoryRuleScopeType; label: string }> = [
  { value: 'GROUP', label: 'GROUP（集团级）' },
  { value: 'COMPANY', label: 'COMPANY（公司级）' },
  { value: 'CATEGORY', label: 'CATEGORY（跟随分类）' }
]

export const CATEGORY_RULE_STATUS_OPTIONS: Array<{ value: CategoryRuleStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'ACTIVE', label: '生效' },
  { value: 'DISABLED', label: '停用' }
]

export const CATEGORY_RULE_PRIORITY_OPTIONS: Array<{ value: CategoryRulePriorityLevel; label: string }> = [
  { value: 'GROUP_MANDATORY', label: 'GROUP_MANDATORY（集团强制）' },
  { value: 'GROUP_DEFAULT', label: 'GROUP_DEFAULT（集团默认）' },
  { value: 'COMPANY_OVERRIDE', label: 'COMPANY_OVERRIDE（公司覆盖）' },
  { value: 'CATEGORY_EXTRA', label: 'CATEGORY_EXTRA（分类扩展）' },
  { value: 'CATEGORY', label: 'CATEGORY（分类默认）' }
]

export function categoryRuleTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const option = CATEGORY_RULE_TYPE_OPTIONS.find((item: { value: CategoryRuleType; label: string }) => item.value === value)
  return option ? option.label : value
}

export function categoryRuleScopeLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'GROUP') return '集团级'
  if (value === 'COMPANY') return '公司级'
  if (value === 'CATEGORY') return '跟随分类'
  return value
}

export function categoryRuleScopeTagType(value?: string | null): TagType {
  if (value === 'GROUP') return 'warning'
  if (value === 'COMPANY') return 'success'
  if (value === 'CATEGORY') return 'info'
  return 'info'
}

export function categoryRuleStatusLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'DRAFT') return '草稿'
  if (value === 'ACTIVE') return '生效'
  if (value === 'DISABLED') return '停用'
  return value
}

export function categoryRuleStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'DISABLED') return 'warning'
  return 'info'
}

export function categoryRulePriorityLabel(value?: string | null): string {
  if (!value) return '—'
  const option = CATEGORY_RULE_PRIORITY_OPTIONS.find(
    (item: { value: CategoryRulePriorityLevel; label: string }) => item.value === value
  )
  return option ? option.label : value
}
