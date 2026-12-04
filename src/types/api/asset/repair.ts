import type { BaseEntity, PageDomain } from '../common'

/** 维修工单（表 asset_repair_record） */
export interface AssetRepairRecord extends BaseEntity {
  id?: string
  /** 维修单号（编码中心 ASSET_REPAIR 发号） */
  repairNo?: string
  assetId?: string
  /** 资产编号快照 */
  assetCode?: string
  /** 资产名称快照 */
  assetName?: string
  /** 来源：字典 erp_asset_repair_source（MANUAL/INSPECTION） */
  sourceType?: string
  /** 来源单据ID（点检记录ID） */
  sourceId?: string
  /** 故障描述 */
  faultDesc?: string
  /** 维修状态：字典 erp_asset_repair_status */
  repairStatus?: string
  /** 维修人姓名 */
  repairPersonName?: string
  /** 维修总成本快照（= other_cost + 完结时点已过账备件成本，服务端回写，不接受前端直传） */
  repairCost?: number
  /** 其他费用（人工/外包等非备件费用，完结时录入；未完结为 null） */
  otherCost?: number | null
  /** 处理方案 */
  solutionDesc?: string
  /** 完成时间 */
  completedTime?: string
  updateByName?: string
}

/** 维修工单查询参数 */
export interface AssetRepairQuery extends PageDomain, Partial<AssetRepairRecord> {}

/** 报修入参 */
export interface AssetRepairCreateForm {
  assetId?: string
  /** 故障描述 */
  faultDesc?: string
}

/** 完结核验入参（路径 {id} 为准；维修费用由服务端算 other_cost + 已过账备件成本） */
export interface AssetRepairCompleteForm {
  id?: string
  repairPersonName?: string
  /** 人工/外包等非备件费用 */
  otherCost?: number
  solutionDesc?: string
}

/** 无法修复入参 */
export interface AssetRepairUnrepairableForm {
  reason?: string
}

/** 备件登记入参（追加式：每次调用只新增行，不替换既有行） */
export interface AssetRepairPartForm {
  items?: AssetRepairPartFormItem[]
}

/** 一行备件：仓库/库区/库位三级必填（出库明细不接受空库位） */
export interface AssetRepairPartFormItem {
  materialId?: string
  planQty?: number
  warehouseSiteId?: string
  zoneSiteId?: string
  locationSiteId?: string
  /** 批次号（物料批次管控时传） */
  lotNo?: string
}

/** 工单备件行（含领料单号/状态与过账成本快照） */
export interface AssetRepairPartItem extends BaseEntity {
  id?: string
  repairId?: string
  assetId?: string
  /** 工单内行号（10/20/30…） */
  lineNo?: number
  materialId?: string
  materialCode?: string
  materialName?: string
  specModel?: string
  unitId?: string
  unitName?: string
  /** 计划领用量 */
  planQty?: number
  /** 归属出库单ID（可多张：已过账的锁定、新行进新草稿） */
  issueId?: string
  issueNo?: string
  /** 领料单状态：DRAFT / POSTED / CANCELLED */
  issueStatus?: string
  /** 实领数量（未过账为空） */
  issuedQty?: number
  /** 过账时点成本单价 */
  unitCost?: number
  lotNo?: string
  /** 本行已领成本（未过账为 0） */
  partCost?: number
}

/** 工单费用视图（对应后端 AssetRepairCostVO） */
export interface AssetRepairCost {
  repairId?: string
  repairStatus?: string
  /** 完结时录入的其他费用 */
  otherCost?: number
  /** 完结快照：备件成本（只含完结时点已过账部分；未完结为 null） */
  partCost?: number | null
  /** 完结快照：合计 = otherCost + partCost（未完结为 null） */
  totalCost?: number | null
  /** 实时备件成本（完结后仓管补过账会大于 partCost） */
  currentPartCost?: number
  /** 补领差异 = currentPartCost - partCost；未完结为 null */
  delta?: number | null
}
