import type { BaseEntity } from '../../../common'

/** 维修工单查询 */
export interface RepairQuery {
  pageNum?: number
  pageSize?: number
  repairNo?: string
  assetCode?: string
  assetName?: string
  faultType?: string
  repairStatus?: string
  /** 来源：MANUAL/INSPECTION */
  sourceType?: string
  /** 报修时间区间起（yyyy-MM-dd，listRepair 内部转为后端 BaseEntity.params 键） */
  beginTime?: string
  /** 报修时间区间止（yyyy-MM-dd，含当日） */
  endTime?: string
}

/** 维修工单（表 md_equipment_repair） */
export interface RepairRecord extends BaseEntity {
  id?: string
  companyId?: string
  repairNo?: string
  assetId?: string
  assetCode?: string
  assetName?: string
  /** 来源：MANUAL/INSPECTION */
  sourceType?: string
  sourceId?: string
  /** 故障类型：字典 erp_eam_fault_type */
  faultType?: string
  startTime?: string
  downtimeMinutes?: number
  faultDesc?: string
  /** 维修状态：PENDING/REPAIRING/COMPLETED/UNREPAIRABLE */
  repairStatus?: string
  repairPersonName?: string
  repairCost?: number
  otherCost?: number
  solutionDesc?: string
  completedTime?: string
  updateByName?: string
}

/** 手工报修表单 */
export interface RepairCreateForm {
  assetId: string
  faultDesc: string
  faultType?: string
}

/** 完结核验表单（id 以路径参数为准，后端会覆盖 body 中的 id，可不传） */
export interface RepairCompleteForm {
  id?: string
  repairPersonName?: string
  otherCost?: number
  solutionDesc?: string
}

/** 无法修复表单 */
export interface RepairUnrepairableForm {
  reason: string
}

/** 工单备件行（含领料出库与成本快照） */
export interface RepairPartItem {
  id?: string
  repairId?: string
  assetId?: string
  lineNo?: number
  materialId?: string
  materialCode?: string
  materialName?: string
  specModel?: string
  unitId?: string
  unitName?: string
  planQty?: number
  issueId?: string
  issueNo?: string
  issueStatus?: string
  issuedQty?: number
  unitCost?: number
  lotNo?: string
  /** 本行已领成本 = issuedQty × unitCost（服务端计算；未过账为 0） */
  partCost?: number
}

/** 备件登记行 */
export interface RepairPartLine {
  materialId: string
  planQty: number
  warehouseSiteId?: string
  zoneSiteId?: string
  locationSiteId?: string
  lotNo?: string
}

/** 备件登记表单（整单提交） */
export interface RepairPartSaveForm {
  items: RepairPartLine[]
}

/** 工单费用明细（完结快照 + 实时备件成本） */
export interface RepairCost {
  repairId?: string
  repairStatus?: string
  otherCost?: number
  partCost?: number
  totalCost?: number
  currentPartCost?: number
  delta?: number
}
