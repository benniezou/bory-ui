import type { BaseEntity, PageDomain } from '../common'

/** 不合格品单 NCR（表 quality_ncr） */
export interface QcNcr extends BaseEntity {
  id?: string
  /** NCR 单号 */
  ncrNo?: string
  /** 关联检验批ID */
  inspId?: string
  /** 来源库存余额ID（多库位时为空） */
  sourceStockId?: string
  /** 来源环节：IQC/IPQC/FQC/CUSTOMER/STOCK */
  sourceType?: string
  materialId?: string
  materialCode?: string
  materialName?: string
  inventoryLotId?: string
  batchNo?: string
  warehouseId?: string
  locationId?: string
  supplierId?: string
  /** 不合格总数量 */
  qtyNg?: number
  /** 当前已冻结隔离数量 */
  qtyHold?: number
  /** 已完成处置数量 */
  qtyDisposed?: number
  /** 严重程度：字典 qc_defect_level */
  defectLevel?: string
  /** 不合格现象描述 */
  defectSummary?: string
  rootCauseType?: string
  rootCauseDesc?: string
  /** 处置方式：字典 qc_disposition_type */
  dispositionType?: string
  /** MRB 评审意见 */
  dispositionOpinion?: string
  /** 单据状态：字典 qc_ncr_status */
  ncrStatus?: string
  handlerName?: string
  closedAt?: string
  delFlag?: string
}

/** 不合格品查询参数 */
export interface QcNcrQueryParams extends PageDomain {
  ncrNo?: string
  materialCode?: string
  inspId?: string
  supplierId?: string
  ncrStatus?: string
  dispositionType?: string
  defectLevel?: string
}

/** 处置入参（POST /qc/ncr/{id}/dispose） */
export interface QcNcrDisposeDTO {
  dispositionType: string
  dispositionOpinion?: string
}

/** NCR 统计（/qc/ncr/stats） */
export interface QcNcrStats {
  openCount?: number
  reviewingCount?: number
  disposingCount?: number
  closedCount?: number
  openHoldQty?: number
}
