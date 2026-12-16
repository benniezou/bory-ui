import type { BaseEntity, PageDomain } from '../../../common'

/** 入库单明细（表 inv_receipt_item） */
export interface StockReceiptItem extends BaseEntity {
  id?: string
  /** 入库单主ID */
  receiptId?: string
  /** 行号 */
  lineNo?: number
  /** 来源单据明细行ID */
  sourceLineId?: string
  /** 物料ID */
  materialId?: string
  /** 物料编码（保存时以主档覆盖） */
  materialCode?: string
  /** 物料名称（保存时以主档覆盖） */
  materialName?: string
  /** 规格型号（保存时以主档覆盖） */
  specModel?: string
  /** 录入数量 */
  inputQty?: number
  /** 录入单位 */
  inputUom?: string
  /** 单位换算系数（转基本单位） */
  conversionRate?: number
  /** 基本单位数量（=录入数量×换算系数） */
  baseQty?: number
  /** 基本计量单位ID（字典 erp_material_unit 的 dict_code） */
  baseUnitId?: string
  /** 基本单位名称快照 */
  baseUom?: string
  /** 是否启用批次管理：0否 1是（以物料主档为准，前端传值无效） */
  lotManaged?: number
  /** 批次号 */
  lotNo?: string
  /** 供应商批号 */
  supplierLotNo?: string
  /** 生产日期 */
  productionDate?: string
  /** 有效期至 */
  expiryDate?: string
  /** 目标库区ID（site.id，usage=ZONE，必填） */
  zoneSiteId?: string
  /** 目标库位ID（site.id，usage=BIN，必填） */
  locationSiteId?: string
  /** 是否需要品质检验：0免检 1需检 */
  iqcRequired?: number
  /** 目标库存状态（由 iqc_required 推导，前端传值无效） */
  targetStockStatus?: string
  /** 不含税单价快照 */
  unitPriceTaxExcl?: number
  delFlag?: string
  /** 库位展示名（仅前端表单暂存，不提交后端） */
  locationName?: string
}

/** 入库单主档（表 inv_receipt） */
export interface StockReceipt extends BaseEntity {
  id?: string
  /** 入库单号：编码中心 STOCK_RECEIPT 发号 */
  receiptNo?: string
  /** 入库类型：字典 erp_inv_receipt_type（PRODUCTION/RETURN/OTHER） */
  receiptType?: string
  /** 来源单据类型 */
  sourceDocType?: string
  /** 来源单据ID */
  sourceDocId?: string
  /** 来源单据号 */
  sourceDocNo?: string
  /** 供应商ID（退料入库可为空） */
  supplierId?: string
  /** 入库仓库ID（site.id，usage=WAREHOUSE） */
  warehouseSiteId?: string
  /** 仓库名称快照 */
  warehouseName?: string
  /** 入库日期 */
  receiptDate?: string
  /** 经手人 */
  handlerName?: string
  /** 单据状态：字典 erp_inv_doc_status（DRAFT/PENDING_AUDIT/AUDITED/POSTED/CANCELLED） */
  docStatus?: string
  /** 总入库数量（基本单位） */
  totalQty?: number
  /** 过账人 */
  postedBy?: string
  /** 过账时间 */
  postedTime?: string
  /** 过账幂等请求号 */
  postRequestId?: string
  delFlag?: string
  /** 入库明细行 */
  items?: StockReceiptItem[]
}

/** 入库单查询参数 */
export interface StockReceiptQueryParams extends PageDomain {
  /** 入库单号（模糊） */
  receiptNo?: string
  /** 入库类型 */
  receiptType?: string
  /** 单据状态 */
  docStatus?: string
  /** 入库仓库ID */
  warehouseSiteId?: string
}

/** 入库单校验结果（errors 非空即拦截，warnings 只提示） */
export interface ReceiptValidationResult {
  passed: boolean
  errors: string[]
  warnings: string[]
}

/** 过账请求：requestId 用于幂等防重，前端每次点击生成一个 */
export interface ReceiptPostRequest {
  requestId: string
}
