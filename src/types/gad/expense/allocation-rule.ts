import type { TagType } from '@/utils/gad/common/display'

export type AllocationRuleType = 'FIXED_RATIO' | 'EQUAL' | 'QUANTITY' | 'HEADCOUNT' | 'CUSTOM'
export type AllocationRuleStatus = 'DRAFT' | 'ACTIVE' | 'INACTIVE'

export interface AllocationRuleQuery {
  pageNum: number
  pageSize: number
  companyId: string
  keyword?: string
  ruleType?: string
  ruleStatus?: string
  expenseCategoryId?: string
  sourceDomain?: string
}

export interface AllocationRuleVO {
  id: string
  companyId?: string | null
  ruleCode: string
  ruleName: string
  ruleType: AllocationRuleType | string
  sourceDomain?: string | null
  expenseCategoryId?: string | null
  allocationBasis?: string | null
  ruleConfig?: string | null
  effectiveFrom?: string | null
  effectiveTo?: string | null
  ruleStatus: AllocationRuleStatus | string
  ruleVersion?: number | null
  createdBy?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface AllocationRuleUpsertPayload {
  companyId: string
  ruleCode: string
  ruleName: string
  ruleType: string
  sourceDomain?: string | null
  expenseCategoryId?: string | null
  allocationBasis?: string | null
  ruleConfig?: string | null
  effectiveFrom: string
  effectiveTo?: string | null
  ruleVersion?: number | null
  reason?: string | null
}

export interface AllocationRuleStatusPayload {
  id: string
  companyId: string
  status: string
  reason?: string | null
}

export interface AllocationRuleVersionPayload {
  id: string
  companyId: string
  ruleName?: string | null
  ruleType?: string | null
  sourceDomain?: string | null
  expenseCategoryId?: string | null
  allocationBasis?: string | null
  ruleConfig?: string | null
  effectiveFrom?: string | null
  effectiveTo?: string | null
  reason?: string | null
}

export interface AllocationPreviewItemPayload {
  targetCompanyId: string
  targetDepartmentId?: string | null
  targetCostCenter?: string | null
  targetProjectCode?: string | null
  basisValue?: number | null
  ratio?: number | null
}

export interface AllocationRulePreviewPayload {
  id: string
  companyId: string
  totalAmount: number
  items: AllocationPreviewItemPayload[]
}

export interface AllocationPreviewLineVO {
  lineNo: number
  targetCompanyId?: string | null
  targetDepartmentId?: string | null
  targetCostCenter?: string | null
  targetProjectCode?: string | null
  ratio?: string | null
  basisValue?: string | null
  allocatedAmount?: string | null
}

export interface AllocationRulePreviewVO {
  ruleId?: string | null
  ruleCode?: string | null
  ruleVersion?: number | null
  ruleType?: string | null
  totalAmount?: string | null
  itemCount?: number | null
  ratioTotal?: string | null
  amountTotal?: string | null
  lines: AllocationPreviewLineVO[]
}

export const ALLOCATION_RULE_TYPE_OPTIONS: Array<{ value: AllocationRuleType; label: string }> = [
  { value: 'FIXED_RATIO', label: '固定比例' },
  { value: 'EQUAL', label: '平均分摊' },
  { value: 'QUANTITY', label: '按数量分摊' },
  { value: 'HEADCOUNT', label: '按人数分摊' },
  { value: 'CUSTOM', label: '自定义分摊' }
]

export const ALLOCATION_RULE_STATUS_OPTIONS: Array<{ value: AllocationRuleStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'ACTIVE', label: '已生效' },
  { value: 'INACTIVE', label: '已停用' }
]

export function allocationRuleTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const hit = ALLOCATION_RULE_TYPE_OPTIONS.find((item) => item.value === value)
  return hit ? hit.label : value
}

export function allocationRuleTypeTagType(value?: string | null): TagType {
  switch (value) {
    case 'FIXED_RATIO':
      return 'success'
    case 'QUANTITY':
    case 'HEADCOUNT':
      return 'warning'
    default:
      return 'info'
  }
}

export function allocationRuleStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const hit = ALLOCATION_RULE_STATUS_OPTIONS.find((item) => item.value === value)
  return hit ? hit.label : value
}

export function allocationRuleStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'ACTIVE':
      return 'success'
    case 'DRAFT':
      return 'warning'
    default:
      return 'info'
  }
}

/** 仅草稿(DRAFT)状态的分摊规则允许修改。 */
export function canEditAllocationRule(status?: string | null): boolean {
  return status === 'DRAFT'
}

/** 已生效(ACTIVE)或已停用(INACTIVE)的分摊规则允许升级新版本。 */
export function canNewAllocationRuleVersion(status?: string | null): boolean {
  return status === 'ACTIVE' || status === 'INACTIVE'
}

/** 当前状态可流转到的目标状态（DRAFT→ACTIVE/INACTIVE；ACTIVE→INACTIVE；INACTIVE→ACTIVE）。 */
export function allocationRuleStatusTargets(status?: string | null): AllocationRuleStatus[] {
  switch (status) {
    case 'DRAFT':
      return ['ACTIVE', 'INACTIVE']
    case 'ACTIVE':
      return ['INACTIVE']
    case 'INACTIVE':
      return ['ACTIVE']
    default:
      return []
  }
}
