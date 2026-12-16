import type { BaseEntity, PageDomain } from '../common'

/** 项目实际成本记录（表 pm_project_cost_record） */
export interface ProjectCost extends BaseEntity {
  id?: string
  projectId?: string
  costNo?: string
  costDate?: string
  /** 字典 erp_pm_cost_category */
  costCategory?: string
  /** 字典 erp_pm_cost_source_type（本期仅 MANUAL） */
  costSourceType?: string
  sourceDocNo?: string
  description?: string
  quantity?: number
  unitCode?: string
  unitPrice?: number
  /** 原币金额 */
  amount?: number
  currency?: string
  /** 折算项目本位币汇率 */
  fxRate?: number
  fxRateDate?: string
  /** 汇率来源快照 */
  fxSource?: string
  fxArchiveId?: string
  fxRateType?: string
  /** 本位币金额（服务端计算 amount × fxRate） */
  baseAmount?: number
  /** 字典 erp_pm_cost_status */
  approvalStatus?: string
  submittedBy?: string
  approvedBy?: string
  approvedAt?: string
  evidenceFileId?: string
  updateByName?: string
  version?: number
}

/** 成本分页查询参数（beginDate/endDate 按 cost_date 过滤） */
export interface ProjectCostQuery extends PageDomain {
  projectId?: string
  costNo?: string
  costCategory?: string
  approvalStatus?: string
  currency?: string
  beginDate?: string
  endDate?: string
}
