import type { BaseEntity, PageDomain } from '../common'

/** 检验批与库存余额桥接（表 quality_insp_stock_link） */
export interface QcInspStockLink extends BaseEntity {
  id?: string
  inspId?: string
  /** 库存余额ID */
  stockId?: string
  warehouseId?: string
  locationId?: string
  inventoryLotId?: string
  /** 初始关联待检数量 */
  qtySource?: number
  /** 已放行转合格数量 */
  qtyReleased?: number
  /** 已判不合格数量 */
  qtyRejected?: number
  /** 已冻结隔离数量 */
  qtyHold?: number
  /** 处理状态：PENDING/PARTIAL/COMPLETED */
  status?: string
}

/** 检验实测结果（表 quality_insp_result） */
export interface QcInspResult extends BaseEntity {
  id?: string
  inspId?: string
  itemId?: string
  itemCode?: string
  itemName?: string
  /** 样本序号（0 为汇总记录） */
  sampleSeq?: number
  /** 值类型：NUMERIC/BOOLEAN/TEXT */
  valueType?: string
  measuredVal?: number
  measuredText?: string
  standardVal?: number
  upperLimit?: number
  lowerLimit?: number
  /** 单项判定：PASS/FAIL */
  itemResult?: string
  defectQty?: number
  defectCode?: string
  defectDesc?: string
  attachmentUrls?: string
}

/** 检验批（表 quality_insp_lot） */
export interface QcInspLot extends BaseEntity {
  id?: string
  /** 检验单号（IQC 发号） */
  inspNo?: string
  /** 检验类型：字典 qc_insp_type */
  inspType?: string
  /** 检验轮次 */
  inspectionRound?: number
  baselineId?: string
  /** 来源单据类型：PURCHASE_RECEIPT/PROD_ORDER/SALES_DELIVERY/STOCK_RECHECK */
  sourceType?: string
  sourceId?: string
  sourceNo?: string
  sourceLineId?: string
  sourceLineNo?: string
  supplierId?: string
  supplierName?: string
  materialId?: string
  materialCode?: string
  materialName?: string
  unit?: string
  warehouseId?: string
  whCode?: string
  locationId?: string
  inventoryLotId?: string
  batchNo?: string
  /** 报检总数量 */
  totalQty?: number
  sampleQty?: number
  qtyPass?: number
  qtyRej?: number
  releaseQty?: number
  /** 检验单状态：字典 qc_insp_status */
  inspStatus?: string
  /** 判定结论：字典 qc_insp_result */
  inspResult?: string
  expectedReleaseAt?: string
  /** 放行状态：字典 qc_release_status */
  releaseStatus?: string
  lastReleaseAt?: string
  inspectorName?: string
  inspectedAt?: string
  delFlag?: string
}

/** 详情中的库存行视图 */
export interface QcStockLinkVO {
  link?: QcInspStockLink
  /** 库位编码 */
  locationCode?: string
}

/** 详情中的检验项目视图 */
export interface QcItemResultVO {
  item?: {
    id?: string
    itemCode?: string
    itemName?: string
    itemCategory?: string
    defectLevel?: string
    valueType?: string
    standardVal?: number
    upperLimit?: number
    lowerLimit?: number
    unit?: string
    inspectionTool?: string
    inspectionMethod?: string
    isMandatory?: string
    sortOrder?: number
  }
  results?: QcInspResult[]
}

/** 检验批详情（/qc/insp-lot/{id} 出参） */
export interface QcLotDetailVO {
  lot?: QcInspLot
  stockLinks?: QcStockLinkVO[]
  items?: QcItemResultVO[]
  results?: QcInspResult[]
}

/** 判定数量分配行 */
export interface QcJudgeDecision {
  linkId: string
  /** 合格放行数量（转 AVAILABLE） */
  passQty: number
  /** 不合格冻结数量（转 HOLD 并生成 NCR） */
  holdQty: number
  remark?: string
}

/** 单项实测结果提交行 */
export interface QcResultItem {
  itemId?: string
  itemCode?: string
  itemName?: string
  sampleSeq?: number
  valueType?: string
  measuredVal?: number
  measuredText?: string
  itemResult?: string
  defectQty?: number
  defectCode?: string
  defectDesc?: string
  attachmentUrls?: string
}

/** 检验判定入参（POST /qc/insp-lot/complete-judge） */
export interface QcJudgeSubmitDTO {
  inspId: string
  inspResult: string
  defectLevel?: string
  defectSummary?: string
  decisions: QcJudgeDecision[]
  items?: QcResultItem[]
}

/** 检验批查询参数 */
export interface QcInspLotQueryParams extends PageDomain {
  inspNo?: string
  sourceNo?: string
  materialCode?: string
  inspType?: string
  inspStatus?: string
  releaseStatus?: string
}

/** 检验批统计（/qc/insp-lot/stats） */
export interface QcInspLotStats {
  pendingCount?: number
  inProgressCount?: number
  releasedTodayCount?: number
  failedCount?: number
}
