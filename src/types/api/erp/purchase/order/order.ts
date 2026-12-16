import type { BaseEntity, PageDomain } from '../../../common'

/** 采购订单明细（表 purchase_order_item） */
export interface PurchaseOrderItem extends BaseEntity {
  id?: string
  poId?: string
  /** 来源采购申请明细ID（手工下单为空） */
  prItemId?: string
  lineNo?: number
  materialId?: string
  /** 计量单位ID：字典 erp_material_unit 的 dict_code */
  unitId?: string
  /** 订购数量 */
  orderQty?: number
  /** 含税单价 */
  unitPrice?: number
  /** 行税率（%） */
  taxRate?: number
  /** 行不含税金额（服务端重算） */
  untaxedAmount?: number
  /** 行税额（服务端重算） */
  taxAmount?: number
  /** 行含税金额（服务端重算） */
  totalAmount?: number
  /** 行交货日期 */
  deliveryDate?: string
  /** 累计已收货（只读） */
  receivedQty?: number
  /** 累计合格入库（只读） */
  qualifiedQty?: number
  /** 行状态：0 待到货 / 1 部分到货 / 2 已完成 / 3 已关闭 */
  lineStatus?: string
  materialCode?: string
  materialName?: string
  specModel?: string
  unitName?: string
  /** 资产类标识：1 是 / 0 否 */
  assetFlag?: string
  /** 资产大类：字典 erp_asset_category（assetFlag=1 时必选） */
  assetCategory?: string
  /** 剩余可收量（只读回填） */
  remainQty?: number
}

/** 采购订单主表（表 purchase_order） */
export interface PurchaseOrder extends BaseEntity {
  id?: string
  /** 订单号：编码中心发号 */
  poNo?: string
  /** 供应商ID */
  supplierId?: string
  /** 采购员用户ID */
  buyerUserId?: string
  /** 下单日期 */
  orderDate?: string
  /** 约定交货日期 */
  deliveryDate?: string
  /** 结算币种 */
  currency?: string
  /** 默认税率（%） */
  taxRate?: number
  untaxedAmount?: number
  taxAmount?: number
  totalAmount?: number
  /** 结算账期（天） */
  paymentDays?: number
  /** 审批状态：字典 erp_doc_audit_status */
  auditStatus?: string
  /** 执行状态：字典 erp_po_status，只由收货回写 */
  poStatus?: string
  delFlag?: string
  /** 乐观锁版本号：修改时必须原样回传，版本不一致后端返回 409「已被他人修改」 */
  version?: number
  items?: PurchaseOrderItem[]
  supplierCode?: string
  supplierName?: string
}

/** 采购订单查询参数 */
export interface PurchaseOrderQueryParams extends PageDomain {
  poNo?: string
  supplierId?: string
  auditStatus?: string
  poStatus?: string
}

/** 收货页订单选择项（/purchase/option/order） */
export interface PurchaseOrderOption {
  id: string
  poNo: string
  supplierId?: string
  supplierName?: string
  orderDate?: string
}
