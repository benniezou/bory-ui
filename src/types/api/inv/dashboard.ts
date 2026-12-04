/** 工作台最近过账流水（后端裁剪字段，不走 InventoryTransaction 全量） */
export interface RecentTransaction {
  id?: string
  txNo?: string
  docNo?: string
  bizType?: string
  materialCode?: string
  direction?: string
  changeQty?: number
  afterQty?: number
  txTime?: string
}

/** 工作台汇总（后端 DashboardSummaryVO） */
export interface DashboardSummary {
  /** 有库存的物料数（SKU） */
  materialSkuCount?: number
  /** 在库总量 */
  totalOnHandQty?: number
  /** 可用总量 */
  availableQty?: number
  /** 待检数量 */
  iqcPendingQty?: number
  /** 不合格数量 */
  rejectedQty?: number
  /** 冻结数量 */
  holdQty?: number
  /** 报废数量 */
  scrapQty?: number
  /** 待办单据总数 */
  pendingDocCount?: number
  /** 未过账入库单数 */
  pendingReceiptCount?: number
  /** 有待检库存的行数 */
  pendingIqcCount?: number
  /** 移库待办数（V1 未启用，固定 0） */
  pendingTransferCount?: number
  /** 预警数：15 天内到期批次 */
  warningCount?: number
  /** 最近过账流水（最多 10 条） */
  recentTransactions?: RecentTransaction[]
}

/** 工作台待办项（后端 getDashboardTodos 返回的 Map） */
export interface DashboardTodo {
  /** 待办类型：RECEIPT 未过账入库单 */
  todoType?: string
  docId?: string
  docNo?: string
  title?: string
  status?: string
  bizDate?: string
}
