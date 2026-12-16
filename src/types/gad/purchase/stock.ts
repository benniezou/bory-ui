/**
 * GAD-02.2.8 库存余额/流水只读类型（后端 `StockBalanceVO/StockTransactionVO`）。
 *
 * 可用量口径：available = on_hand − reserved − frozen（服务端库列已保证），前端只展示不重算。
 */

export type Id = string

export interface StockBalance {
  id?: Id
  companyId: Id
  itemId: Id
  itemCode?: string
  itemName?: string
  specification?: string
  locationId?: Id
  lotNo?: string
  unitCode?: string
  onHandQty: string
  reservedQty: string
  frozenQty: string
  availableQty: string
  averageUnitCost?: string
  inventoryAmount?: string
  lastTransactionAt?: string
  updatedAt?: string
}

export interface StockBalanceQueryParams {
  pageNum: number
  pageSize: number
  companyId?: Id
  itemId?: Id
  locationId?: Id
  lotNo?: string
  keyword?: string
  aggregateByItem?: boolean
  /** 白名单：available/onHand/updatedAt */
  sortField?: string
  /** asc | desc */
  sortOrder?: string
}

export interface StockBalancePage {
  rows: StockBalance[]
  total: number
}

export type TransactionDirection = 'IN' | 'OUT'

export interface StockTransaction {
  id: Id
  companyId: Id
  transactionNo: string
  transactionType?: string
  businessType?: string
  businessId?: Id
  businessLineId?: Id
  itemId: Id
  itemCode?: string
  itemName?: string
  locationId?: Id
  lotNo?: string
  direction: TransactionDirection
  quantity: string
  unitCode?: string
  unitCost?: string
  amount?: string
  balanceBefore?: string
  balanceAfter?: string
  reversalOfId?: Id
  transactionAt?: string
  operatorId?: Id
  createdAt?: string
}

export interface StockTransactionQueryParams {
  pageNum: number
  pageSize: number
  companyId?: Id
  itemId?: Id
  locationId?: Id
  lotNo?: string
  transactionType?: string
  direction?: TransactionDirection
  businessId?: Id
  businessType?: string
  beginTime?: string
  endTime?: string
}

export interface StockTransactionPage {
  rows: StockTransaction[]
  total: number
}
