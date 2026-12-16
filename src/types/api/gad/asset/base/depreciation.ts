import type { BaseEntity, PageDomain } from '../../../common'

/** 折旧批次（表 asset_depreciation，一期一个活批次） */
export interface AssetDepreciation extends BaseEntity {
  id?: string
  /** 计提期间 YYYY-MM */
  periodMonth?: string
  /** 批次号（编码中心 ASSET_DEPRECIATION 发号） */
  batchNo?: string
  /** 批次类型：字典 erp_asset_depreciation_batch_type（NORMAL/REVERSAL） */
  batchType?: string
  /** 触发来源：MANUAL / SCHEDULED */
  triggerSource?: string
  /** 计提资产数（实际计提了金额的行数） */
  assetCount?: number
  /** 本批应处理资产数（候选快照） */
  assetTotal?: number
  /** 已处理数（分批进度指标） */
  processedCount?: number
  /** 计提总额（冲销批为负数） */
  totalDepreciationAmount?: number
  /** 批次状态：字典 erp_asset_depreciation_status（RUNNING/POSTED/REVERSED/FAILED） */
  batchStatus?: string
  /** 执行开始/结束时间 */
  startTime?: string
  finishTime?: string
  /** 耗时（毫秒）：后端为包装 Long，经全局 Jackson 配置序列化为字符串 */
  costMillis?: string
  /** 失败或冲销原因 */
  errorMessage?: string
  /** 冲销批次指向被冲销批次 */
  reversalOfId?: string
  /** 被冲销批次回指冲销批次 */
  reversedById?: string
}

/** 折旧明细（表 asset_depreciation_detail） */
export interface AssetDepreciationDetail extends BaseEntity {
  id?: string
  /** 所属批次ID */
  depreciationId?: string
  /** 计提期间 YYYY-MM */
  periodMonth?: string
  assetId?: string
  /** 资产编号快照 */
  assetCode?: string
  /** 资产名称快照 */
  assetName?: string
  /** 原值快照 */
  originalValue?: number
  /** 本期折旧额 */
  monthDepreciationAmount?: number
  /** 计提后累计折旧 */
  accumulatedAfter?: number
  /** 计提后净值 */
  netValueAfter?: number
  /** 分录类型：字典 erp_asset_depreciation_entry（CHARGE 计提 / REVERSAL 冲销） */
  entryType?: string
  /** 冲销行指向被冲销的计提行 */
  reversalOfDetailId?: string
}

/** 批次详情（批次 + 明细） */
export interface AssetDepreciationDetailResult {
  batch?: AssetDepreciation
  details?: AssetDepreciationDetail[]
}

/** 折旧批次查询参数 */
export interface AssetDepreciationQuery extends PageDomain, Partial<AssetDepreciation> {}

/** 执行计提入参 */
export interface AssetDepreciationRunForm {
  /** 计提期间 YYYY-MM（空由前端 picker 保证非空） */
  periodMonth?: string
}

/** 折旧试算入参 */
export interface AssetDepreciationPreviewForm {
  /** 计提期间 YYYY-MM */
  periodMonth?: string
}

/** 试算逐资产行（与正式计提同口径） */
export interface AssetDepreciationPreviewLine {
  assetId?: string
  assetCode?: string
  assetName?: string
  assetCategory?: string
  originalValue?: number
  /** 本期计提前的累计折旧 */
  accumulatedBefore?: number
  /** 本期折旧额 */
  monthAmount?: number
  /** 计提后累计折旧 */
  accumulatedAfter?: number
  /** 计提后净值 */
  netValueAfter?: number
}

/** 试算结果：汇总 + 前 500 行明细 */
export interface AssetDepreciationPreviewResult {
  periodMonth?: string
  /** 候选资产数 */
  assetTotal?: number
  /** 可计提数 */
  eligibleCount?: number
  /** 跳过数（已提足/未启用等） */
  skipCount?: number
  /** 计提总额 */
  totalAmount?: number
  /** 明细是否被截断（eligibleCount > lines.length） */
  truncated?: boolean
  lines?: AssetDepreciationPreviewLine[]
}

/** 冲销入参 */
export interface AssetDepreciationReverseForm {
  /** 冲销原因（必填，≤200 字） */
  reason?: string
}
