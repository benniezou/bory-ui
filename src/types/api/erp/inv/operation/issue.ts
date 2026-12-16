import type { BaseEntity, PageDomain } from '../../../common'

/** 出库单明细（表 inv_issue_item） */
export interface InventoryIssueItem extends BaseEntity {
  id?: string
  /** 出库单主ID */
  issueId?: string
  /** 行号 */
  lineNo?: number
  /** 来源单据明细行ID */
  sourceLineId?: string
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
  /** 出库数量（基本单位） */
  issueQty?: number
  /** 批次号（批次管控物料必填） */
  lotNo?: string
  /** 库存状态：字典 erp_inv_stock_status（缺省 AVAILABLE） */
  stockStatus?: string
  /** 出库库区ID（site.id） */
  zoneSiteId?: string
  /** 出库库位ID（site.id） */
  locationSiteId?: string
  /** 核销预占ID（inv_reservation.id，可空；指定时过账同步冲减预占） */
  reservationId?: string
  /** 出库记账成本单价（过账后按余额回填） */
  unitCost?: number
  delFlag?: string
}

/** 出库单主档（表 inv_issue） */
export interface InventoryIssue extends BaseEntity {
  id?: string
  /** 出库单号：编码中心 STOCK_ISSUE 发号 */
  issueNo?: string
  /** 出库类型：字典 erp_inv_issue_type（PRODUCTION_PICK/SALES_OUT/OTHER） */
  issueType?: string
  /** 来源单据类型 */
  sourceDocType?: string
  /** 来源单据ID */
  sourceDocId?: string
  /** 来源单据号 */
  sourceDocNo?: string
  /** 领用部门/客户名称 */
  receivingDept?: string
  /** 出库仓库ID（site.id，usage=WAREHOUSE） */
  warehouseSiteId?: string
  /** 仓库名称快照 */
  warehouseName?: string
  /** 出库日期 */
  issueDate?: string
  /** 经手人/领料人 */
  handlerName?: string
  /** 单据状态：字典 erp_inv_doc_status（DRAFT/POSTED/CANCELLED） */
  docStatus?: string
  /** 总出库数量（基本单位） */
  totalQty?: number
  /** 过账人 */
  postedBy?: string
  /** 过账时间 */
  postedTime?: string
  /** 过账幂等请求号 */
  postRequestId?: string
  delFlag?: string
  /** 出库明细行 */
  items?: InventoryIssueItem[]
}

/** 出库单查询参数 */
export interface IssueQueryParams extends PageDomain {
  /** 出库单号（模糊） */
  issueNo?: string
  /** 出库类型 */
  issueType?: string
  /** 单据状态 */
  docStatus?: string
}
