import type { BaseEntity, PageDomain } from '../../../common'

/** 合约覆盖物料范围（表 agreement_item） */
export interface AgreementItem extends BaseEntity {
  id?: string
  agreementId?: string
  /** 物料ID */
  materialId?: string
  /** 物料编码快照 */
  materialCode?: string
  /** 物料名称快照 */
  materialName?: string
  /** 规格型号快照 */
  specModel?: string
  /** 物料合约状态：ACTIVE 生效 / INACTIVE 停用 */
  itemStatus?: string
  /** 物料纳入合约日期 */
  effectiveDate?: string
  /** 物料退出合约日期 */
  expiryDate?: string
  /** 基础单位ID（展示用） */
  baseUnitId?: string
  /** 基础单位名称（回填） */
  unitName?: string
}

/** 合约变更记录（表 agreement_change） */
export interface AgreementChange extends BaseEntity {
  id?: string
  changeNo?: string
  agreementId?: string
  /** 变更类型：字典 erp_agreement_change_type */
  changeType?: string
  /** 变更前数据快照（JSON 文本） */
  beforeData?: string
  /** 变更后数据快照（JSON 文本） */
  afterData?: string
  changeReason?: string
  /** 变更状态：DRAFT/PENDING_APPROVAL/APPROVED/REJECTED */
  status?: string
  applyBy?: string
  applyTime?: string
  approveBy?: string
  approveTime?: string
  agreementNo?: string
  agreementName?: string
  agreementEffectiveDate?: string
}

/** 厂商合约主档（表 agreement） */
export interface Agreement extends BaseEntity {
  id?: string
  /** 合约编号：编码中心 AGREEMENT 规则发号 */
  agreementNo?: string
  agreementName?: string
  /** 合约类型：字典 erp_agreement_type */
  agreementType?: string
  supplierId?: string
  /** 双方商务合同编号 */
  externalContractNo?: string
  signedDate?: string
  effectiveDate?: string
  expiryDate?: string
  buyerUserId?: string
  currency?: string
  /** 付款条件：字典 supplier_payment_terms */
  paymentTerms?: string
  /** 运费承担：字典 supplier_freight_pay */
  freightPay?: string
  deliveryTerms?: string
  taxType?: string
  /** 默认税率（%），13 表示 13% */
  taxRate?: number
  /** 合约状态：字典 erp_agreement_status */
  status?: string
  versionNo?: number
  parentId?: string
  items?: AgreementItem[]
  changes?: AgreementChange[]
  supplierCode?: string
  supplierName?: string
  itemCount?: number
}

/** 厂商合约查询参数 */
export interface AgreementQueryParams extends PageDomain {
  agreementNo?: string
  agreementName?: string
  supplierId?: string
  agreementType?: string
  status?: string
  /** 生效日期起（含） */
  effectiveDate?: string
}

/** 供应商物料供货能力（表 supplier_material） */
export interface SupplierMaterial extends BaseEntity {
  id?: string
  supplierId?: string
  materialId?: string
  /** 厂商料号 */
  supplierPartNo?: string
  /** 采购单位（字典 erp_material_unit 的 dict_value） */
  purchaseUom?: string
  /** 标准采购前置天数 */
  leadTime?: number
  /** 前置期类型：字典 erp_lead_time_type */
  leadTimeType?: string
  /** 最低采购量 MOQ */
  minOrderQty?: number
  /** 采购倍数 */
  orderMultiple?: number
  /** 经济订购量 */
  eoq?: number
  /** 月供应能力 */
  monthlyCapacity?: number
  capacityUom?: string
  sourcePlace?: string
  /** 是否重量计价：0否 1是 */
  weightPricing?: number
  /** 供货资格状态：字典 erp_supplier_qual_status */
  qualificationStatus?: string
  /** 是否优选：0否 1是 */
  preferredFlag?: number
  supplierCode?: string
  supplierName?: string
  materialCode?: string
  materialName?: string
  specModel?: string
  /** 生效价格条数（回填） */
  priceCount?: number
  delFlag?: string
}

/** 供应商采购价格（表 supplier_price） */
export interface SupplierPrice extends BaseEntity {
  id?: string
  supplierMaterialId?: string
  agreementId?: string
  agreementItemId?: string
  /** 价格类型：字典 erp_price_type（AGREEMENT/SPOT/SPECIAL） */
  priceType?: string
  currency?: string
  /** 原始报价（按计价基数） */
  price?: number
  priceUom?: string
  /** 计价数量基数，100 表示每 100 单位报此价 */
  priceUnitQty?: number
  /** 是否含税：0不含税 1含税 */
  taxIncluded?: number
  /** 税率（%） */
  taxRate?: number
  /** 阶梯适用最小数量 */
  minQty?: number
  /** 阶梯适用最大数量（空表示无上限） */
  maxQty?: number
  effectiveDate?: string
  expiryDate?: string
  /** 价格状态：字典 erp_price_status */
  priceStatus?: string
  changeReason?: string
  supplierId?: string
  supplierName?: string
  materialId?: string
  materialCode?: string
  materialName?: string
  purchaseUom?: string
  agreementNo?: string
}

/** 供应商分配策略（表 supplier_source_rule） */
export interface SupplierSourceRule extends BaseEntity {
  id?: string
  materialId?: string
  supplierMaterialId?: string
  /** 分配策略组，默认 DEFAULT */
  allocationGroup?: string
  /** 优先级：数字越小越优先 */
  priority?: number
  /** 分配比例（%），60 表示 60% */
  allocationRate?: number
  /** 分配模式：字典 erp_allocation_mode */
  allocationMode?: string
  effectiveDate?: string
  expiryDate?: string
  /** ACTIVE生效 / INACTIVE停用 / EXPIRED过期 */
  status?: string
  supplierId?: string
  supplierName?: string
  materialCode?: string
  materialName?: string
  qualificationStatus?: string
}

/** 供货能力查询参数 */
export interface SupplierMaterialQueryParams extends PageDomain {
  supplierId?: string
  materialId?: string
  qualificationStatus?: string
}

/** 阶梯价格查询参数 */
export interface SupplierPriceQueryParams extends PageDomain {
  supplierMaterialId?: string
  supplierId?: string
  materialId?: string
  priceType?: string
  priceStatus?: string
}

/** 选商试算请求 */
export interface SourcingRequest {
  materialId: string
  demandQty: number
  /** 期望到货日期，为空按今天起算 */
  expectedDate?: string
}

/** 选商试算推荐行 */
export interface SourcingRecommendation {
  supplierMaterialId?: string
  supplierId?: string
  supplierCode?: string
  supplierName?: string
  supplierPartNo?: string
  qualificationStatus?: string
  preferredFlag?: number
  purchaseUom?: string
  leadTime?: number
  leadTimeType?: string
  minOrderQty?: number
  orderMultiple?: number
  monthlyCapacity?: number
  /** 建议采购量（MOQ/倍数圆整后） */
  suggestQty?: number
  priceId?: string
  priceType?: string
  price?: number
  priceUom?: string
  priceUnitQty?: number
  taxIncluded?: number
  taxRate?: number
  /** 折算后的含税单价（每个采购单位） */
  taxIncludedPrice?: number
  currency?: string
  estimatedAmount?: number
  agreementId?: string
  agreementNo?: string
  effectiveDate?: string
  expiryDate?: string
  allocationRate?: number
  allocationMode?: string
  priority?: number
  /** 按前置期倒推的最晚下单日 */
  latestOrderDate?: string
  /** 风险等级：OK / WARN / BLOCK */
  riskLevel?: string
  riskMessage?: string
  blockedReason?: string
}
