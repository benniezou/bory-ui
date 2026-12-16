import type { BaseEntity, PageDomain } from '../../common'

/** 销售发货明细（表 sales_delivery_line） */
export interface SalesDeliveryLine extends BaseEntity {
  id?: string
  /** 发货单主ID */
  deliveryId?: string
  /** 行号（10/20/30 步进） */
  lineNo?: number
  /** 销售订单明细行ID */
  orderLineId?: string
  /** 物料ID */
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
  /** 发货仓库ID */
  warehouseSiteId?: string
  /** 拣货库区ID（必须属于发货仓库子树） */
  zoneSiteId?: string
  /** 库区名称快照 */
  zoneName?: string
  /** 拣货库位ID（必须属于库区子树） */
  locationSiteId?: string
  /** 库位编码快照 */
  locationCode?: string
  /** 库位名称快照 */
  locationName?: string
  /** 批次号（无批次物料为空串） */
  lotNo?: string
  /** 库存状态：字典 erp_inv_stock_status */
  stockStatus?: string
  /** 关联库存预占ID（过账时核销） */
  reservationId?: string
  /** 本次发货数量（基本单位） */
  shipQty?: number
  delFlag?: string
}

/** 销售发货单主档（表 sales_delivery） */
export interface SalesDelivery extends BaseEntity {
  id?: string
  /** 发货单号：编码中心 SALES_DELIVERY 发号 */
  deliveryNo?: string
  /** 销售订单ID */
  orderId?: string
  /** 销售订单号快照 */
  orderNo?: string
  /** 客户ID */
  customerId?: string
  /** 客户编码快照 */
  customerCode?: string
  /** 客户名称快照 */
  customerName?: string
  /** 发货仓库ID */
  warehouseSiteId?: string
  /** 仓库名称快照 */
  warehouseName?: string
  /** 收货人快照 */
  receiverName?: string
  /** 收货电话快照 */
  receiverPhone?: string
  /** 收货地址全文快照 */
  shippingAddress?: string
  /** 承运商 */
  carrierName?: string
  /** 运单号 */
  trackingNo?: string
  /** 计划发货日期 */
  plannedShipDate?: string
  /** 实际出库时间（过账回写） */
  actualShipTime?: string
  /** 库存出库单ID（过账回写） */
  stockDocId?: string
  /** 库存出库单号快照（过账回写） */
  stockDocNo?: string
  /** 发货单状态：字典 erp_delivery_status */
  deliveryStatus?: string
  /** 发货总数量（基本单位） */
  totalShipQty?: number
  delFlag?: string
  /** 发货明细行 */
  lines?: SalesDeliveryLine[]
}

/** 销售发货单查询参数 */
export interface SalesDeliveryQueryParams extends PageDomain {
  /** 发货单号（模糊） */
  deliveryNo?: string
  /** 销售订单号（模糊） */
  orderNo?: string
  /** 客户名称（模糊） */
  customerName?: string
  /** 发货单状态 */
  deliveryStatus?: string
  /** 销售订单ID */
  orderId?: string
  /** 客户ID */
  customerId?: string
  /** 发货仓库ID */
  warehouseSiteId?: string
}
