/**
 * GAD-02.1.2 物品供应商关联 + 报价类型（以后端 VO/DTO 为唯一来源）。
 *
 * 口径（见 `vo/ItemSupplierVO`、`vo/ItemQuotationVO`、`dto/ItemSupplierUpsertRequest`）：
 * - ID 一律 string；金额/数量字符串小数，不做 number 往返；
 * - 关联四态 PENDING/ACTIVE/SUSPENDED/TERMINATED（02.1.2 §7 冻结口径）；
 * - 本表无 version_no：状态动作只传 companyId（服务端原子 CAS）；
 * - 报价只追加：改价=新增记录，作废=独立端点（无改价请求类型）；
 * - 动作码 CLOSE 表示「终止」（后端 SupplyActions 无 TERMINATE，映射见交付报告）。
 */

export type Id = string

export type LinkageStatus = 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'TERMINATED'

/** 报价价格类型（关联表 price_type） */
export type LinkagePriceType = 'CONTRACT' | 'QUOTE' | 'HISTORY'

/** 后端 availableActions 动作码（关联切片子集） */
export type LinkageActionCode = 'VIEW' | 'EDIT' | 'CONFIRM' | 'SUSPEND' | 'RESUME' | 'CLOSE'

export interface ItemSupplierLinkage {
  id: Id
  companyId: Id
  itemId?: Id
  itemCode?: string
  itemName?: string
  supplierId?: Id
  supplierCode?: string
  supplierName?: string
  supplierItemCode?: string
  supplierItemName?: string
  quotedPrice?: string
  itemQtyPerSupplierUnit?: string
  supplierUnitCode?: string
  contractPrice?: string
  taxRate?: string
  priceType?: LinkagePriceType
  sourceQuotationId?: Id
  isDefault?: number
  isPreferred?: number
  currencyCode?: string
  leadTimeDays?: number
  status: LinkageStatus
  effectiveFrom?: string
  effectiveTo?: string
  terminatedAt?: string
  terminateReason?: string
  remark?: string
  createdBy?: Id
  createdAt?: string
  updatedBy?: Id
  updatedAt?: string
  availableActions?: LinkageActionCode[]
}

/** 与后端 `ItemQuotationVO` 一一对应 */
export interface ItemQuotation {
  id: Id
  companyId: Id
  quotationNo: string
  itemId?: Id
  itemCode?: string
  supplierId?: Id
  supplierName?: string
  unitCode?: string
  quotedPrice?: string
  currencyCode?: string
  minOrderQty?: string
  taxRate?: string
  leadTimeDays?: number
  validFrom?: string
  validTo?: string
  sourceType?: 'MANUAL' | 'HISTORY' | 'IMPORT' | 'QUOTE_DOC'
  attachmentRefs?: string
  remark?: string
  createdBy?: Id
  createdAt?: string
  currentEffective?: boolean
  expired?: boolean
  version?: number
}

/** 关联建档/修改入参（身份字段 itemId/supplierId 建后不可换） */
export interface LinkageUpsertPayload {
  companyId: Id
  itemId?: Id
  supplierId?: Id
  supplierItemCode?: string
  supplierItemName?: string
  quotedPrice?: string
  itemQtyPerSupplierUnit?: string
  supplierUnitCode?: string
  contractPrice?: string
  taxRate?: string
  priceType?: LinkagePriceType
  isDefault?: number
  isPreferred?: number
  currencyCode?: string
  leadTimeDays?: number
  remark?: string
  effectiveFrom?: string
  effectiveTo?: string
}

export interface LinkageUpdatePayload extends LinkageUpsertPayload {
  id: Id
}

/** 报价登记（只追加；quotationNo 手工录入且公司内唯一） */
export interface QuotationUpsertPayload {
  companyId: Id
  quotationNo: string
  itemId: Id
  supplierId: Id
  unitCode?: string
  quotedPrice: string
  currencyCode?: string
  minOrderQty?: string
  taxRate?: string
  leadTimeDays?: number
  validFrom?: string
  validTo: string
  sourceType?: 'MANUAL' | 'HISTORY' | 'IMPORT' | 'QUOTE_DOC'
  attachmentRefs?: string
  remark?: string
}

export const LINKAGE_STATUS_LABELS: Record<LinkageStatus, string> = {
  PENDING: '待确认',
  ACTIVE: '合作中',
  SUSPENDED: '已暂停',
  TERMINATED: '已终止'
}

export const LINKAGE_ACTION_LABELS: Record<LinkageActionCode, string> = {
  VIEW: '详情',
  EDIT: '编辑',
  CONFIRM: '确认',
  SUSPEND: '暂停',
  RESUME: '恢复',
  CLOSE: '终止'
}
