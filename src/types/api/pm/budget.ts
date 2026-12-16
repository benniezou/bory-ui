import type { BaseEntity, PageDomain } from '../common'

/** 项目预算主档（表 pm_project_budget，一项目一预算） */
export interface ProjectBudget extends BaseEntity {
  id?: string
  projectId?: string
  budgetNo?: string
  budgetVersion?: number
  currency?: string
  /** 预算总额（服务端按明细合计） */
  totalBudgetAmount?: number
  approvedAmount?: number
  /** 字典 erp_pm_budget_status */
  status?: string
  submittedBy?: string
  submittedAt?: string
  approvedBy?: string
  approvedAt?: string
  updateByName?: string
  version?: number
}

/** 预算明细（表 pm_project_budget_item） */
export interface ProjectBudgetItem extends BaseEntity {
  id?: string
  budgetId?: string
  projectId?: string
  /** 默认归属阶段；为空表示项目级 */
  phaseId?: string
  itemNo?: number
  costCategory?: string
  itemName?: string
  periodStart?: string
  periodEnd?: string
  budgetQty?: number
  unitPrice?: number
  budgetAmount?: number
  /** 是否要求阶段/月度分配：0 否 / 1 是 */
  allocationRequired?: number
}

/** 预算明细行保存项（新增/编辑/调整共用，整表替换） */
export interface ProjectBudgetItemForm {
  phaseId?: string
  costCategory?: string
  itemName?: string
  periodStart?: string
  periodEnd?: string
  budgetQty?: number
  unitPrice?: number
  budgetAmount?: number
  allocationRequired?: number
  remark?: string
}

/** 预算新增/编辑表单 */
export interface ProjectBudgetForm {
  id?: string
  version?: number
  projectId?: string
  currency?: string
  remark?: string
  items: ProjectBudgetItemForm[]
}

/** 预算阶段/月度分配（表 pm_project_budget_allocation） */
export interface ProjectBudgetAllocation extends BaseEntity {
  id?: string
  projectId?: string
  budgetId?: string
  budgetItemId?: string
  phaseId?: string
  /** yyyy-MM */
  periodMonth?: string
  allocationAmount?: number
  allocationNote?: string
}

/** 分配切片（阶段与月份二选一） */
export interface ProjectBudgetAllocationLine {
  phaseId?: string
  periodMonth?: string
  allocationAmount?: number
  allocationNote?: string
}

/** 分配维护表单（按明细整体替换） */
export interface ProjectBudgetAllocationForm {
  budgetItemId?: string
  lines: ProjectBudgetAllocationLine[]
}

/** 预算调整履历（表 pm_project_budget_change） */
export interface ProjectBudgetChangeRecord extends BaseEntity {
  id?: string
  projectId?: string
  budgetId?: string
  changeNo?: string
  fromVersion?: number
  toVersion?: number
  beforeAmount?: number
  afterAmount?: number
  changeReason?: string
  /** 字典 erp_pm_budget_change_status */
  approvalStatus?: string
  approvedBy?: string
  approvedAt?: string
}

/** 预算调整表单 */
export interface ProjectBudgetChangeForm {
  version?: number
  changeReason?: string
  items: ProjectBudgetItemForm[]
}

/** 预算详情（主档 + 明细 + 分配） */
export interface ProjectBudgetDetail {
  budget?: ProjectBudget
  items?: ProjectBudgetItem[]
  allocations?: ProjectBudgetAllocation[]
}

/** 预算分页查询参数 */
export interface ProjectBudgetQuery extends PageDomain {
  projectId?: string
  status?: string
}

/** 预算调整履历查询参数 */
export interface ProjectBudgetChangeQuery extends PageDomain {
  projectId?: string
  budgetId?: string
}
