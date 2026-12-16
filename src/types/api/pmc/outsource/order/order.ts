import type { BaseEntity } from '../../../common'

/** 委外订单（表 os_order） */
export interface OsOrder extends BaseEntity {
  id?: string
  /** 订单号（编码规则 OS_ORDER） */
  orderNo?: string
  supplierId?: string
  supplierName?: string
  /** 来源类型：字典 erp_os_source_type */
  sourceType?: string
  sourceRefNo?: string
  /** 订单类型：字典 erp_os_order_type */
  orderType?: string
  outWarehouseId?: string
  inWarehouseId?: string
  orderDate?: string
  expectedDate?: string
  currencyCode?: string
  taxRate?: number
  totalAmount?: number
  untaxedAmount?: number
  /** 订单状态：字典 erp_os_order_status */
  orderStatus?: string
  auditBy?: string
  auditTime?: string
  closeBy?: string
  closeTime?: string
  delFlag?: string
  details?: OsOrderDetail[]
}

/** 订单明细（表 os_order_detail） */
export interface OsOrderDetail extends BaseEntity {
  id?: string
  orderId?: string
  lineNo?: number
  /** 委外方式：字典 erp_os_mode（PROCESS/PRODUCT） */
  subcontractMode?: string
  materialId?: string
  materialCode?: string
  materialName?: string
  specModel?: string
  processId?: string
  processName?: string
  woId?: string
  woNo?: string
  woRoutingId?: string
  bomId?: string
  unitId?: string
  unitName?: string
  planQty?: number
  receivedQty?: number
  qualifiedQty?: number
  rejectedQty?: number
  scrapQty?: number
  /** 计价依据：字典 erp_os_pricing_basis */
  pricingBasis?: string
  unitPrice?: number
  untaxedUnitPrice?: number
  taxRate?: number
  amount?: number
  untaxedAmount?: number
  expectedDate?: string
  /** 行状态：字典 erp_os_line_status */
  lineStatus?: string
  delFlag?: string
  /** 工序子表（仅保存/详情编辑用） */
  operations?: OsOrderOperation[]
  /** 用料子表（仅保存/详情编辑用） */
  materials?: OsOrderMaterial[]
  /** 模具子表（仅保存/详情编辑用） */
  molds?: OsOrderMold[]
}

/** 订单工序行（表 os_order_operation） */
export interface OsOrderOperation extends BaseEntity {
  id?: string
  orderId?: string
  orderDetailId?: string
  operationSeq?: number
  operationCode?: string
  operationName?: string
  planQty?: number
  completedQty?: number
  unitPrice?: number
  amount?: number
  techRequirement?: string
  status?: string
  delFlag?: string
}

/** 订单用料行（表 os_order_material） */
export interface OsOrderMaterial extends BaseEntity {
  id?: string
  orderId?: string
  orderDetailId?: string
  lineNo?: number
  /** 供料方式：字典 erp_os_supply_mode（COMPANY/SUPPLIER） */
  supplyMode?: string
  materialId?: string
  materialCode?: string
  materialName?: string
  specModel?: string
  unitId?: string
  unitName?: string
  perQty?: number
  lossRate?: number
  planQty?: number
  issuedQty?: number
  returnedQty?: number
  consumedQty?: number
  scrapQty?: number
  unitCost?: number
  delFlag?: string
}

/** 订单模具行（表 os_order_mold） */
export interface OsOrderMold extends BaseEntity {
  id?: string
  orderId?: string
  orderDetailId?: string
  assetId?: string
  assetCode?: string
  assetName?: string
  /** 模具归属：字典 erp_os_mold_owner（COMPANY/SUPPLIER） */
  moldOwner?: string
  cavityCount?: number
  lifeShots?: number
  accumulatedShots?: number
  /** 模具状态：字典 erp_os_mold_status */
  moldStatus?: string
  delFlag?: string
}

/** 订单保存体（OsOrderSaveDTO） */
export interface OsOrderForm extends Partial<OsOrder> {
  details: OsOrderDetail[]
}

/** 由需求生成订单入参（OsOrderFromDemandDTO） */
export interface OsOrderFromDemandForm {
  sourceType: string
  sourceId: string
  supplierId: string
  outWarehouseId: string
  inWarehouseId: string
  expectedDate?: string
  remark?: string
}

/** 订单变更单（表 os_order_change） */
export interface OsOrderChange extends BaseEntity {
  id?: string
  changeNo?: string
  orderId?: string
  /** 变更类型 */
  changeType?: string
  /** 变更前快照（JSON 字符串） */
  beforeSnapshot?: string
  /** 变更后快照（JSON 字符串） */
  afterSnapshot?: string
  changeReason?: string
  /** 审核状态 */
  auditStatus?: string
  auditBy?: string
  auditTime?: string
  delFlag?: string
}

/** 变更行（OsChangeLineDTO） */
export interface OsChangeLine {
  orderDetailId: string
  planQty?: number
  unitPrice?: number
  expectedDate?: string
  materials?: OsOrderMaterial[]
}

/** 变更保存体（OsOrderChangeSaveDTO） */
export interface OsOrderChangeForm {
  orderId: string
  changeType: string
  changeReason?: string
  lines: OsChangeLine[]
}

/** 交付/超损预警日志（表 os_alert_log） */
export interface OsAlertLog extends BaseEntity {
  id?: string
  alertNo?: string
  /** 预警类型：字典 erp_os_alert_type */
  alertType?: string
  /** 预警级别：字典 erp_os_alert_level */
  alertLevel?: string
  alertKey?: string
  orderId?: string
  orderDetailId?: string
  supplierId?: string
  alertMessage?: string
  alertDate?: string
  /** 处理状态：字典 erp_os_handle_status */
  handleStatus?: string
  handledBy?: string
  handledTime?: string
}

/** 结案单项校验结果 */
export interface CloseCheckItem {
  code: string
  label: string
  pass: boolean
  message?: string
}

/** 结案「三清」校验结果（CloseCheckVO） */
export interface CloseCheck {
  singleClear: boolean
  materialClear: boolean
  moldReturned: boolean
  pass: boolean
  details: CloseCheckItem[]
}

/** 订单详情（OsOrderDetailVO） */
export interface OsOrderDetailVO {
  order?: OsOrder
  details?: OsOrderDetail[]
  operations?: OsOrderOperation[]
  materials?: OsOrderMaterial[]
  molds?: OsOrderMold[]
  changes?: OsOrderChange[]
  issueDocCount?: number
  receiptDocCount?: number
  pendingQcCount?: number
  totalIssuedQty?: number
  totalReceivedQty?: number
  totalQualifiedQty?: number
  totalRejectedQty?: number
  totalScrapQty?: number
}
