import type { BaseEntity, PageDomain } from '../../../common'

/**
 * 生产工单用料行（表 production_order_material）
 *
 * - unitUsageQty 单耗、scrapRate 损耗率(%)、requiredQty 需求量由服务端按 BOM 展开或提交时重算
 * - reservedQty 当前仍在锁定的预占量，issuedQty 已领、returnedQty 已退，均为只读
 * - unissuedQty 未领量 = 需求 − 已领 + 已退，仅详情出参回填
 */
export interface ProductionOrderMaterial extends BaseEntity {
  id?: string
  moId?: string
  /** 行号（10 递增） */
  lineNo?: number
  materialId?: string
  materialCode?: string
  materialName?: string
  specModel?: string
  baseUnitId?: string
  baseUom?: string
  /** 单耗（decimal 18,6） */
  unitUsageQty?: number
  /** 损耗率(%) */
  scrapRate?: number
  /** 需求量 = 计划数量 × 单耗 × (1 + 损耗率/100) */
  requiredQty?: number
  /** 当前有效预占量（只读） */
  reservedQty?: number
  /** 累计已领（只读） */
  issuedQty?: number
  /** 累计已退（只读） */
  returnedQty?: number
  /** 未领量（只读回填） */
  unissuedQty?: number
  /** 发料仓库（缺省用工单默认库位） */
  issueWarehouseSiteId?: string
  issueWarehouseName?: string
  /** 供料方式：字典 erp_mo_supply_type（PICK/BACKFLUSH） */
  supplyType?: string
  delFlag?: string
}

/** 工序报工记录（表 production_work_report） */
export interface ProductionWorkReport extends BaseEntity {
  id?: string
  reportNo?: string
  moId?: string
  moNo?: string
  /** 工序序号（缺省 10） */
  operationSeq?: number
  operationName?: string
  workstationSiteId?: string
  workstationSiteName?: string
  equipmentCode?: string
  operatorName?: string
  /** 本次合格数量 */
  qualifiedQty?: number
  /** 本次报废数量 */
  scrapQty?: number
  /** 工时 */
  workHours?: number
  reportTime?: string
  delFlag?: string
}

/**
 * 生产工单主表（表 production_order）
 *
 * - 单据动线：建单(BOM展开)→下达锁料→领料→报工→完工入库
 * - moStatus / materialReserveStatus / completedQty / scrapQty 由服务端维护，前端只读
 */
export interface ProductionOrder extends BaseEntity {
  id?: string
  moNo?: string
  /** 工单类型：字典 erp_mo_type */
  moType?: string
  /** 来源类型：字典 erp_mo_source_type */
  sourceType?: string
  sourceOrderId?: string
  sourceOrderNo?: string
  sourceLineId?: string
  /** 来源 MRP 批次号（MRP 下推工单非空） */
  mrpBatchNo?: string
  /** 主生产建议ID（合单时只记首条，全部建议看溯源接口） */
  mrpSuggestionId?: string
  /** 产出物料ID */
  productId?: string
  productCode?: string
  productName?: string
  specModel?: string
  baseUnitId?: string
  baseUom?: string
  bomId?: string
  bomVersion?: string
  /** 生产车间（site-selector PRODUCTION 用途） */
  workshopSiteId?: string
  workshopSiteCode?: string
  workshopSiteName?: string
  /** 完工目标入库仓库/库区/库位 */
  targetWarehouseSiteId?: string
  targetWarehouseName?: string
  targetZoneSiteId?: string
  targetLocationSiteId?: string
  targetLocationCode?: string
  planQty?: number
  /** 累计完工（只读） */
  completedQty?: number
  /** 累计报废（只读） */
  scrapQty?: number
  /** 父工单ID/工单号（MRP 多层级下推时非空） */
  parentOrderId?: string
  parentOrderNo?: string
  /** BOM 层级（手工工单为空，顶级建议为 0） */
  bomLevel?: number
  /** 时间围栏锁定：0否 1是 */
  timeFenceLocked?: number
  planStartDate?: string
  planEndDate?: string
  actualStartTime?: string
  actualEndTime?: string
  /** 工单状态：字典 erp_mo_status（只读） */
  moStatus?: string
  /** 齐套状态：字典 erp_mo_reserve_status（只读） */
  materialReserveStatus?: string
  /** 最近一次下达的齐套缺口行数（只读） */
  kittingShortageCount?: number
  /** 最近一次齐套时间（只读） */
  kittingReleasedTime?: string
  /** 作废原因/时间/人（只读） */
  voidReason?: string
  voidTime?: string
  voidBy?: string
  /** 优先级 1-10，缺省 5 */
  priority?: number
  delFlag?: string
  materials?: ProductionOrderMaterial[]
  reports?: ProductionWorkReport[]
}

/** 下达缺口引用的精简建议字段（PUT /production/order/release/{id} 出参内嵌） */
export interface MrpSuggestionRef {
  id?: string
  materialCode?: string
  materialName?: string
  baseUom?: string
  grossReqQty?: number
  availableStockQty?: number
  shortageQty?: number
  requiredDate?: string
  status?: string
}

/** 工单下达结果 */
export interface MoReleaseResult {
  moId?: string
  moNo?: string
  moStatus?: string
  materialReserveStatus?: string
  totalRequiredQty?: number
  totalReservedQty?: number
  /** 是否齐套 */
  kitted?: boolean
  /** 缺口行数 */
  shortageLineCount?: number
  suggestions?: MrpSuggestionRef[]
}

/** 领料明细行 */
export interface MoPickLine {
  lineId?: string
  qty?: number
  zoneSiteId?: string
  locationSiteId?: string
  lotNo?: string
}

/** 领料请求（POST /production/order/pick） */
export interface MoPickForm {
  moId?: string
  pickDate?: string
  remark?: string
  /** 为空表示按各行未领量全领 */
  lines?: MoPickLine[]
}

/** 完工入库请求（POST /production/order/complete） */
export interface MoCompleteForm {
  moId?: string
  /** 本次合格数量，缺省=计划−已完工 */
  qualifiedQty?: number
  scrapQty?: number
  warehouseSiteId?: string
  zoneSiteId?: string
  locationSiteId?: string
  lotNo?: string
  productionDate?: string
  remark?: string
}

/** 工单列表查询参数 */
export interface ProductionOrderQueryParams extends PageDomain {
  moNo?: string
  moType?: string
  sourceType?: string
  moStatus?: string
  materialReserveStatus?: string
  productId?: string
  productCode?: string
  productName?: string
  workshopSiteId?: string
}

/** 工单状态流转日志（表 production_order_state_log，只追加不修改） */
export interface ProductionOrderStateLog {
  id?: string
  orderId?: string
  orderNo?: string
  /** 事件编码：RELEASE/PICK/REPORT/COMPLETE/VOID/MRP_PUSH_CREATE */
  eventCode?: string
  fromMoStatus?: string
  toMoStatus?: string
  fromKitStatus?: string
  toKitStatus?: string
  idempotencyKey?: string
  /** 是否触发 MRP 重算：0否 1是 */
  mrpRecalcTriggered?: number
  /** 触发或关联的 MRP 批次号 */
  mrpBatchNo?: string
  /** 扩展上下文（JSON 字符串） */
  extPayload?: string
  operator?: string
  operateTime?: string
}

/** 工单与 MRP 生产建议关联（表 production_order_mrp_rel，一条建议只属于一张工单） */
export interface ProductionOrderMrpRel {
  id?: string
  orderId?: string
  orderNo?: string
  planRunId?: string
  mrpBatchNo?: string
  suggestionId?: string
  suggestionNo?: string
  bomLevel?: number
  suggestedQty?: number
  idempotencyKey?: string
  createBy?: string
  createTime?: string
}

/** 工单 MRP 溯源聚合（GET /production/order/{id}/trace） */
export interface ProductionOrderMrpTrace {
  orderId?: string
  orderNo?: string
  mrpBatchNo?: string
  mrpSuggestionId?: string
  bomLevel?: number
  parentOrderId?: string
  parentOrderNo?: string
  /** 并入本工单的生产建议（合单时不止一条） */
  suggestions?: ProductionOrderMrpRel[]
  /** 父工单链（由近及远） */
  ancestors?: ProductionOrder[]
  /** 直接子工单 */
  children?: ProductionOrder[]
}
