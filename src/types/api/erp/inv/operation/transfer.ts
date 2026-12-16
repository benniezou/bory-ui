import type { BaseEntity, PageDomain } from '../../../common'

/** 调拨单明细（表 inv_transfer_item） */
export interface InventoryTransferItem extends BaseEntity {
  id?: string
  /** 调拨单主ID */
  transferId?: string
  /** 行号 */
  lineNo?: number
  /** 物料ID（material.id） */
  materialId?: string
  /** 物料编码快照（保存时以主档覆盖） */
  materialCode?: string
  /** 物料名称快照（保存时以主档覆盖） */
  materialName?: string
  /** 规格型号快照（保存时以主档覆盖） */
  specModel?: string
  /** 基本计量单位ID（保存时以主档覆盖） */
  baseUnitId?: string
  /** 基本单位名称快照（保存时以主档覆盖） */
  baseUom?: string
  /** 调拨数量（基本单位） */
  transferQty?: number
  /** 批次号（批次管控物料必填） */
  lotNo?: string
  /** 库存状态：字典 erp_inv_stock_status（缺省 AVAILABLE） */
  stockStatus?: string
  /** 调出库区ID（site.id） */
  fromZoneSiteId?: string
  /** 调出库位ID（site.id） */
  fromLocationSiteId?: string
  /** 调入库区ID（site.id） */
  toZoneSiteId?: string
  /** 调入库位ID（site.id） */
  toLocationSiteId?: string
  /** 调拨记账成本单价（过账后按调出余额回填） */
  unitCost?: number
  delFlag?: string
}

/** 调拨单主档（表 inv_transfer） */
export interface InventoryTransfer extends BaseEntity {
  id?: string
  /** 调拨单号：编码中心 STOCK_TRANSFER 发号 */
  transferNo?: string
  /** 调拨类型：字典 erp_inv_transfer_type（INTER_WAREHOUSE/INTRA_WAREHOUSE） */
  transferType?: string
  /** 调出仓库ID（site.id） */
  fromWarehouseSiteId?: string
  /** 调出仓库名称快照 */
  fromWarehouseName?: string
  /** 调入仓库ID（site.id） */
  toWarehouseSiteId?: string
  /** 调入仓库名称快照 */
  toWarehouseName?: string
  /** 调拨日期 */
  transferDate?: string
  /** 经手人 */
  handlerName?: string
  /** 状态：字典 erp_inv_transfer_status（DRAFT/COMPLETED/CANCELLED） */
  status?: string
  /** 总调拨数量（基本单位） */
  totalQty?: number
  /** 过账人 */
  postedBy?: string
  /** 过账时间 */
  postedTime?: string
  /** 过账幂等请求号 */
  postRequestId?: string
  delFlag?: string
  /** 调拨明细行 */
  items?: InventoryTransferItem[]
}

/** 调拨单查询参数 */
export interface TransferQueryParams extends PageDomain {
  /** 调拨单号（模糊） */
  transferNo?: string
  /** 调拨类型 */
  transferType?: string
  /** 状态 */
  status?: string
}
