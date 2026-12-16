import type { BaseEntity, PageDomain } from '../../../common'

/** 即时库存余额（表 inv_balance，六维唯一：物料+仓库+库区+库位+批次+库存状态） */
export interface InventoryBalance extends BaseEntity {
  id?: string
  /** 物料ID */
  materialId?: string
  /** 物料编码快照 */
  materialCode?: string
  /** 物料名称快照 */
  materialName?: string
  /** 规格型号快照 */
  specModel?: string
  /** 基本计量单位ID（字典 erp_material_unit 的 dict_code） */
  baseUnitId?: string
  /** 基本计量单位名称快照 */
  baseUom?: string
  /** 仓库ID（site.id，usage=WAREHOUSE） */
  warehouseSiteId?: string
  /** 仓库名称快照 */
  warehouseName?: string
  /** 库区ID（site.id，usage=ZONE） */
  zoneSiteId?: string
  /** 库区名称快照 */
  zoneName?: string
  /** 库位ID（site.id，usage=BIN） */
  locationSiteId?: string
  /** 库位编码快照 */
  locationCode?: string
  /** 库位名称快照 */
  locationName?: string
  /** 批次ID（无批次物料为 0） */
  lotId?: string
  /** 批次号（无批次物料为空串） */
  lotNo?: string
  /** 库存状态：字典 erp_inv_stock_status */
  stockStatus?: string
  /** 在库数量（基本单位） */
  onHandQty?: number
  /** 预留数量 */
  reservedQty?: number
  /** 冻结数量 */
  frozenQty?: number
  /** 可用数量（=在库-预留-冻结） */
  availableQty?: number
  /** 移动加权单位成本 */
  unitCost?: number
  /** 最近来源业务类型 */
  lastSourceType?: string
  /** 最近来源单据号 */
  lastSourceNo?: string
  /** 版本号（仅排查用，不参与乐观锁） */
  version?: number
}

/** 库存变动流水（表 inv_transaction，只追加不修改） */
export interface InventoryTransaction extends BaseEntity {
  id?: string
  /** 库存流水号 */
  txNo?: string
  /** 幂等防重键（单据类型:单据号:行ID:动作） */
  idempotentKey?: string
  /** 业务类型：字典 erp_inv_tx_type */
  bizType?: string
  /** 单据类型：PURCHASE_RECEIPT / STOCK_RECEIPT 等 */
  docType?: string
  /** 业务单据主ID */
  docId?: string
  /** 业务单据号 */
  docNo?: string
  /** 业务单据明细行ID */
  docLineId?: string
  /** 上游来源单据号 */
  sourceDocNo?: string
  /** 库存余额ID */
  balanceId?: string
  /** 物料ID */
  materialId?: string
  /** 物料编码 */
  materialCode?: string
  /** 仓库ID（site.id） */
  warehouseSiteId?: string
  /** 库区ID（site.id） */
  zoneSiteId?: string
  /** 库位ID（site.id） */
  locationSiteId?: string
  /** 批次号 */
  lotNo?: string
  /** 库存状态 */
  stockStatus?: string
  /** 方向：IN 增加 / OUT 减少 */
  direction?: string
  /** 变动前在库数量 */
  beforeQty?: number
  /** 本次变动数量（正数） */
  changeQty?: number
  /** 变动后在库数量 */
  afterQty?: number
  /** 基本单位 */
  baseUom?: string
  /** 过账操作人 */
  operator?: string
  /** 过账时间 */
  txTime?: string
}

/** 库存批次档案（表 inv_lot） */
export interface InventoryLot extends BaseEntity {
  id?: string
  /** 系统批次号（同物料内唯一） */
  lotNo?: string
  /** 物料ID */
  materialId?: string
  /** 物料编码快照 */
  materialCode?: string
  /** 供应商ID */
  supplierId?: string
  /** 供应商批号 */
  supplierLotNo?: string
  /** 生产日期 */
  productionDate?: string
  /** 有效期至 */
  expiryDate?: string
  /** 首次来源单据类型 */
  sourceDocType?: string
  /** 首次来源单据号 */
  sourceDocNo?: string
  /** 批次状态：字典 erp_inv_lot_status */
  status?: string
  delFlag?: string
}

/** 库存查询参数（对应后端 StockQueryRequest） */
export interface StockQueryParams extends PageDomain {
  /** 物料编码（模糊） */
  materialCode?: string
  /** 物料名称（模糊） */
  materialName?: string
  /** 仓库ID（site.id） */
  warehouseSiteId?: string
  /** 库区ID（site.id） */
  zoneSiteId?: string
  /** 库位ID（site.id） */
  locationSiteId?: string
  /** 批次号（模糊） */
  lotNo?: string
  /** 库存状态 */
  stockStatus?: string
  /** 库存状态多选 */
  stockStatusList?: string[]
  /** 仅看有货行 */
  onlyInStock?: boolean
}

/** 库存详情：余额 + 批次档案 + 流水（后端 getStockDetail 返回 Map） */
export interface StockDetail {
  stock: InventoryBalance
  lot?: InventoryLot
  transactions: InventoryTransaction[]
}
