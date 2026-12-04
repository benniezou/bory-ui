/**
 * MRP 批次对比行（表侧 union all 聚合，Service 补 delta 与 changeType）
 *
 * - A 为基准批次、B 为对比批次，delta* 一律 B − A
 * - aShortageQty/bShortageQty = 采购建议缺口 + 生产建议净需求
 */
export interface MrpCompareRow {
  materialId?: string
  materialCode?: string
  materialName?: string
  baseUom?: string
  /** 批次A：毛需求 */
  aGrossQty?: number
  /** 批次A：净需求 */
  aNetQty?: number
  /** 批次A：采购建议量 */
  aPurchaseQty?: number
  /** 批次A：生产建议量 */
  aProductionQty?: number
  /** 批次A：总缺口（采购+生产） */
  aShortageQty?: number
  /** 批次B：毛需求 */
  bGrossQty?: number
  /** 批次B：净需求 */
  bNetQty?: number
  /** 批次B：采购建议量 */
  bPurchaseQty?: number
  /** 批次B：生产建议量 */
  bProductionQty?: number
  /** 批次B：总缺口（采购+生产） */
  bShortageQty?: number
  /** 净需求变化（B−A） */
  deltaNetQty?: number
  /** 采购建议变化（B−A） */
  deltaPurchaseQty?: number
  /** 生产建议变化（B−A） */
  deltaProductionQty?: number
  /** 总缺口变化（B−A） */
  deltaShortageQty?: number
  /** 变化类型：ADDED 新增 / REMOVED 消失 / CHANGED 变化 / UNCHANGED 不变 */
  changeType?: string
}

/** 批次对比结果（GET /production/mrp/compare，对应 MrpCompareResultVO） */
export interface MrpCompareResult {
  /** 基准批次 */
  runA?: Record<string, any>
  /** 对比批次 */
  runB?: Record<string, any>
  totalRows?: number
  addedCount?: number
  removedCount?: number
  changedCount?: number
  unchangedCount?: number
  rows?: MrpCompareRow[]
}
