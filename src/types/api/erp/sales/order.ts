import type { BaseEntity, PageDomain } from '../../common'

/** 可核销预占（订单行审核锁库的余额维度，未发量查询时回填） */
export interface SalesReservationView {
  /** 预占ID（inv_reservation.id） */
  id?: string
  /** 预占单号 */
  reservationNo?: string
  /** 关联库存余额ID */
  balanceId?: string
  /** 库区ID */
  zoneSiteId?: string
  /** 库区名称 */
  zoneName?: string
  /** 库位ID */
  locationSiteId?: string
  /** 库位编码 */
  locationCode?: string
  /** 库位名称 */
  locationName?: string
  /** 批次号 */
  lotNo?: string
  /** 库存状态：字典 erp_inv_stock_status */
  stockStatus?: string
  /** 预占数量 */
  reservedQty?: number
  /** 已核销数量 */
  fulfilledQty?: number
  /** 可发余量 = 预占 - 已核销 */
  remainingQty?: number
}

/** 销售订单明细（表 sales_order_line） */
export interface SalesOrderLine extends BaseEntity {
  id?: string
  /** 订单主ID */
  orderId?: string
  /** 行号（10/20/30 步进） */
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
  /** 订购数量（基本单位） */
  orderQty?: number
  /** 已预占数量（审核锁库回写，只读） */
  reservedQty?: number
  /** 已发货数量（发货过账回写，只读） */
  deliveredQty?: number
  /** 不含税单价 */
  unitPriceExclTax?: number
  /** 税率（百分比） */
  taxRate?: number
  /** 含税单价（服务端重算，只读） */
  unitPriceInclTax?: number
  /** 不含税金额（服务端重算，只读） */
  amountExclTax?: number
  /** 税额（服务端重算，只读） */
  taxAmount?: number
  /** 含税金额（服务端重算，只读） */
  amountInclTax?: number
  /** 行要求交付日期 */
  lineDeliveryDate?: string
  /** 引用的客户合约明细ID（引用后物料/价格按合约锁定，服务端硬校验） */
  contractLineId?: string
  /** 行状态：字典 erp_so_line_status */
  lineStatus?: string
  delFlag?: string
  /** 未发数量 = 订购 - 已发货（只读回填） */
  unshippedQty?: number
  /** 可核销预占（未发量查询时回填，用于发货拣货匹配） */
  reservations?: SalesReservationView[]
}

/** 销售订单主档（表 sales_order） */
export interface SalesOrder extends BaseEntity {
  id?: string
  /** 销售订单号：编码中心 SALES_ORDER 发号 */
  orderNo?: string
  /** 订单类型：STANDARD 标准订单 */
  orderType?: string
  /** 客户ID */
  customerId?: string
  /** 引用的客户合约主档ID（多合约混合单为空，服务端回填） */
  contractId?: string | null
  /** 合约系统流水号快照（服务端回填） */
  contractNo?: string
  /** 客户编码快照 */
  customerCode?: string
  /** 客户名称快照 */
  customerName?: string
  /** 客户联系人ID */
  contactId?: string
  /** 联系人快照 */
  contactName?: string
  /** 联系人电话快照 */
  contactPhone?: string
  /** 收货地址ID */
  shippingAddressId?: string
  /** 收货人快照 */
  receiverName?: string
  /** 收货电话快照 */
  receiverPhone?: string
  /** 收货地址全文快照 */
  shippingAddress?: string
  /** 发货仓库ID（site.id，usage=WAREHOUSE） */
  warehouseSiteId?: string
  /** 仓库名称快照 */
  warehouseName?: string
  /** 订单日期 */
  orderDate?: string
  /** 要求交付日期 */
  deliveryDate?: string
  /** 币种 */
  currency?: string
  /** 默认税率（百分比，13 表示 13%） */
  taxRate?: number
  /** 付款条件（COD/NET30/NET60/NET90） */
  paymentTerm?: string
  /** 销售员 */
  salesperson?: string
  /** 总数量（基本单位） */
  totalQty?: number
  /** 不含税总额 */
  totalAmountExclTax?: number
  /** 税额合计 */
  totalTaxAmount?: number
  /** 价税合计 */
  totalAmountInclTax?: number
  /** 订单状态：字典 erp_so_status */
  orderStatus?: string
  /** 预占状态：字典 erp_so_reserve_status */
  reserveStatus?: string
  /** 审核人 */
  approvedBy?: string
  /** 审核时间 */
  approvedTime?: string
  delFlag?: string
  /** 订单明细行 */
  lines?: SalesOrderLine[]
}

/** 销售订单查询参数 */
export interface SalesOrderQueryParams extends PageDomain {
  /** 订单号（模糊） */
  orderNo?: string
  /** 客户名称（模糊） */
  customerName?: string
  /** 订单状态 */
  orderStatus?: string
  /** 预占状态 */
  reserveStatus?: string
  /** 客户ID */
  customerId?: string
  /** 发货仓库ID */
  warehouseSiteId?: string
}

/** 客户履约默认值（/sales/order/customer-defaults/{customerId}） */
export interface SalesCustomerDefaults {
  customerId?: string
  customerCode?: string
  customerName?: string
  /** 默认币种 */
  currency?: string
  /** 默认税率（%） */
  taxRate?: number
  /** 付款条件 */
  paymentTerm?: string
  /** 授信额度 */
  creditLimit?: number
  /** 默认发货仓库ID（未配置时为空，需手选） */
  defaultWarehouseSiteId?: string | null
  /** 默认发货仓库名称 */
  defaultWarehouseName?: string | null
  /** 默认收货地址ID */
  addressId?: string | null
  /** 默认收货人 */
  receiverName?: string | null
  /** 默认收货电话 */
  receiverPhone?: string | null
  /** 默认收货地址全文 */
  shippingAddress?: string | null
  /** 默认联系人ID */
  contactId?: string | null
  /** 默认联系人 */
  contactName?: string | null
  /** 默认联系人电话 */
  contactPhone?: string | null
}
