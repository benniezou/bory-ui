import type { BaseEntity, PageDomain } from '../../../common'

/** 模具使用记录（表 mold_usage；后端 Long 已序列化为字符串） */
export interface MoldUsage extends BaseEntity {
  id?: string
  /** 使用单号（编码中心 MOLD_USAGE 发号） */
  usageNo?: string
  /** 使用类型：字典 erp_mold_usage_type（PRODUCTION/TRIAL/DEBUG） */
  usageType?: string
  moldId?: string
  /** 产出物料ID（TRIAL/DEBUG 可空） */
  materialId?: string
  /** BOM ID（可空） */
  bomId?: string
  /** 生产工单ID（TRIAL/DEBUG 可空） */
  productionOrderId?: string
  /** 工序号 */
  operationSeq?: number
  /** 设备编码 */
  equipmentCode?: string
  /** 设备名称 */
  equipmentName?: string
  operatorId?: string
  operatorName?: string
  /** 寿命方式快照：COUNTER/OUTPUT_QTY */
  lifeMethod?: string
  /** 上模时间 */
  startTime?: string
  /** 下模时间 */
  endTime?: string
  /** 开始计数器读数（COUNTER） */
  startCounter?: number
  /** 结束计数器读数（COUNTER） */
  endCounter?: number
  /** 上模时工单累计报工基线（OUTPUT_QTY） */
  startBaselineQty?: number
  /** 下模时系统自动计算的产量 */
  autoOutputQty?: number
  /** 车间确认产量 */
  outputQty?: number
  /** 人工修正原因 */
  adjustReason?: string
  qualifiedQty?: number
  scrapQty?: number
  /** 实际模次（COUNTER） */
  actualCycles?: number
  /** 本次寿命消耗 */
  lifeConsumption?: number
  /** 状态：字典 erp_mold_usage_status（USING/COMPLETED/CANCELLED） */
  status?: string
  delFlag?: string
  /** 列表行补充：模具编号（后端 MoldUsageVO） */
  moldCode?: string
  /** 列表行补充：模具名称（后端 MoldUsageVO） */
  moldName?: string
  /** 列表行补充：产出物料编码（后端 MoldUsageVO） */
  materialCode?: string
  /** 列表行补充：产出物料名称（后端 MoldUsageVO） */
  materialName?: string
  /** 列表行补充：工单号（后端 MoldUsageVO；TRIAL/DEBUG 无） */
  productionOrderNo?: string
}

/** 使用记录分页查询（单号模糊，模具/类型/状态/工单精确） */
export interface MoldUsageQuery extends PageDomain {
  usageNo?: string
  moldId?: string
  usageType?: string
  status?: string
  productionOrderId?: string
}

/**
 * 上模入参（对应后端 StartUsageDTO）
 *
 * PRODUCTION 必须给 productionOrderId + materialId（后端校验工单状态与产出物料）；
 * TRIAL/DEBUG 可不绑工单。COUNTER 计量模具必须给 startCounter。
 */
export interface StartUsageForm {
  moldId: string
  usageType: string
  materialId?: string
  bomId?: string
  productionOrderId?: string
  operationSeq?: number
  equipmentCode?: string
  equipmentName?: string
  /** 开始计数器读数（COUNTER 必填） */
  startCounter?: number
  remark?: string
}

/** 可用模具查询（按物料/BOM/类型过滤） */
export interface MoldAvailableQuery {
  materialId?: string
  bomId?: string
  typeCode?: string
  keyword?: string
}

/**
 * 下模结算入参（对应后端 FinishUsageDTO）
 *
 * COUNTER 必须给 endCounter；OUTPUT_QTY 的 outputQty 为空表示采用系统自动值，
 * 确认值与自动值不一致时必须给 adjustReason。
 */
export interface FinishUsageForm {
  usageId: string
  /** 结束计数器读数（COUNTER 必填） */
  endCounter?: number
  /** 车间确认产量（OUTPUT_QTY；为空取系统自动值） */
  outputQty?: number
  /** 确认值≠自动值时必填的修正原因 */
  adjustReason?: string
}
