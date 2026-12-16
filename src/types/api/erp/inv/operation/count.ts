import type { BaseEntity, PageDomain } from '../../../common'

/** 盘点单明细（表 inv_count_item） */
export interface InventoryCountItem extends BaseEntity {
  id?: string
  /** 盘点单主ID */
  countId?: string
  /** 行号 */
  lineNo?: number
  /** 账面库存余额ID（inv_balance.id） */
  balanceId?: string
  /** 物料ID（material.id） */
  materialId?: string
  /** 物料编码快照 */
  materialCode?: string
  /** 物料名称快照 */
  materialName?: string
  /** 规格型号快照 */
  specModel?: string
  /** 基本计量单位ID */
  baseUnitId?: string
  /** 基本单位名称快照 */
  baseUom?: string
  /** 仓库ID（site.id） */
  warehouseSiteId?: string
  /** 库区ID（site.id） */
  zoneSiteId?: string
  /** 库位ID（site.id） */
  locationSiteId?: string
  /** 库位编码快照 */
  locationCode?: string
  /** 批次号 */
  lotNo?: string
  /** 库存状态：字典 erp_inv_stock_status */
  stockStatus?: string
  /** 账面数量快照（创建盘点单时取在库量） */
  bookQty?: number
  /** 实盘录入数量（未盘为空） */
  actualQty?: number
  /** 盈亏差异（生成列 actual_qty - book_qty，正盈负亏，只读） */
  diffQty?: number
  /** 账面成本单价快照 */
  unitCost?: number
  /** 盘点人 */
  counterName?: string
  delFlag?: string
}

/** 盘点单主档（表 inv_count） */
export interface InventoryCount extends BaseEntity {
  id?: string
  /** 盘点单号：编码中心 STOCK_COUNT 发号 */
  countNo?: string
  /** 盘点范围：WAREHOUSE 整仓 / ZONE 按库区 */
  countScope?: string
  /** 是否盲盘：0明盘 1盲盘（隐藏账面数） */
  isBlind?: number
  /** 盘点仓库ID（site.id） */
  warehouseSiteId?: string
  /** 仓库名称快照 */
  warehouseName?: string
  /** 盘点库区ID（按库区盘点时必填） */
  zoneSiteId?: string
  /** 库区名称快照 */
  zoneName?: string
  /** 盘点基准日期 */
  countDate?: string
  /** 状态：字典 erp_inv_count_status（DRAFT/COUNTING/POSTED/CANCELLED） */
  status?: string
  /** 盘盈数量合计 */
  totalGainQty?: number
  /** 盘亏数量合计 */
  totalLossQty?: number
  /** 过账人 */
  postedBy?: string
  /** 过账时间 */
  postedTime?: string
  /** 过账幂等请求号 */
  postRequestId?: string
  delFlag?: string
  /** 盘点明细行 */
  items?: InventoryCountItem[]
}

/** 盘点单查询参数 */
export interface CountQueryParams extends PageDomain {
  /** 盘点单号（模糊） */
  countNo?: string
  /** 状态 */
  status?: string
  /** 盘点范围 */
  countScope?: string
}
