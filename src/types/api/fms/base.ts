import type { BaseEntity, PageDomain } from '../common'

/** 税码档案（表 fm_tax_code） */
export interface FmTaxCode extends BaseEntity {
  id?: string
  taxCode?: string
  taxName?: string
  /** 税种：INPUT 进项 / OUTPUT 销项 */
  taxCategory?: string
  /** 税率小数（0.13 = 13%） */
  taxRate?: number
  effectiveDate?: string
  expiryDate?: string
  enabled?: number
  version?: number
}

export interface FmTaxCodeQuery extends PageDomain {
  taxCode?: string
  taxName?: string
  taxCategory?: string
  enabled?: number
}

/** 辅助核算类型（表 fm_auxiliary_type） */
export interface FmAuxiliaryType extends BaseEntity {
  id?: string
  typeCode?: string
  typeName?: string
  enabled?: number
  version?: number
}

/** 辅助核算档案（表 fm_auxiliary_item） */
export interface FmAuxiliaryItem extends BaseEntity {
  id?: string
  typeId?: string
  itemCode?: string
  itemName?: string
  sourceType?: string
  sourceId?: string
  enabled?: number
  version?: number
}

export interface FmAuxiliaryItemQuery extends PageDomain {
  typeId?: string
  /** 按档案编码/名称模糊匹配 */
  keyword?: string
}

/** 现金流量项目（表 fm_cash_flow_item） */
export interface FmCashFlowItem extends BaseEntity {
  id?: string
  itemCode?: string
  itemName?: string
  /** OPERATING / INVESTING / FINANCING */
  cashFlowCategory?: string
  /** INFLOW / OUTFLOW */
  direction?: string
  enabled?: number
  version?: number
}

export interface FmCashFlowItemQuery extends PageDomain {
  itemCode?: string
  itemName?: string
  cashFlowCategory?: string
  direction?: string
  enabled?: number
}

/** 核算政策（表 fm_accounting_policy） */
export interface FmAccountingPolicy extends BaseEntity {
  id?: string
  policyCode?: string
  policyName?: string
  /** JSON 文本，后端保存时校验格式 */
  policyValue?: string
  effectiveDate?: string
  enabled?: number
  version?: number
}

export interface FmAccountingPolicyQuery extends PageDomain {
  policyCode?: string
  policyName?: string
  enabled?: number
}
