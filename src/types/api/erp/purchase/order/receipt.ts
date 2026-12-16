import type { BaseEntity, PageDomain } from '../../../common'

/** 采购收货明细（表 purchase_receipt_item） */
export interface PurchaseReceiptItem extends BaseEntity {
  id?: string
  receiptId?: string
  /** 关联采购订单明细ID */
  poItemId?: string
  lineNo?: number
  materialId?: string
  unitId?: string
  /** 本次到货数量 */
  arrivalQty?: number
  /** 合格数量 */
  qualifiedQty?: number
  /** 不合格数量 */
  unqualifiedQty?: number
  /** 拒收数量 */
  rejectedQty?: number
  warehouseId?: string
  locationId?: string
  /** 批次号 */
  batchNo?: string
  materialCode?: string
  materialName?: string
  specModel?: string
  unitName?: string
  /** 资产类标识（来源订单行，详情接口回填） */
  assetFlag?: string
  /** 资产大类（来源订单行，详情接口回填） */
  assetCategory?: string
}

/** 采购收货单主表（表 purchase_receipt） */
export interface PurchaseReceipt extends BaseEntity {
  id?: string
  /** 收货单号：编码中心发号 */
  receiptNo?: string
  /** 采购订单ID */
  poId?: string
  /** 供应商ID：服务端以订单为准 */
  supplierId?: string
  /** 收货日期 */
  receiptDate?: string
  /** 供应商送货单号 */
  deliveryNoteNo?: string
  /** 单据状态：字典 erp_receipt_status（本模块只落 2 已入库 / 3 已作废） */
  receiptStatus?: string
  delFlag?: string
  /** CNERP厂区代码：非空表示历史导入单（不可作废，不参与订单进度回写） */
  cCode?: string
  items?: PurchaseReceiptItem[]
  poNo?: string
  supplierCode?: string
  supplierName?: string
}

/** 采购收货查询参数 */
export interface PurchaseReceiptQueryParams extends PageDomain {
  receiptNo?: string
  poId?: string
  supplierId?: string
  receiptStatus?: string
}
