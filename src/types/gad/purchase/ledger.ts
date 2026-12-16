/**
 * GAD-02.1.8 采购账务台账类型（对齐后端 `vo/PurchaseLedgerVO`、`vo/LedgerSummaryVO`、
 * `vo/FinanceSyncLogVO`、`dto/LedgerQuery`）。
 *
 * 硬性口径（后端 VO 注释 + 设计文档裁决 1/2/7）：
 * - 台账是视图 `v_gad_purchase_ledger` 的投影，**只读**：行由「已确认 / 已冲销」执行单产生，
 *   冲销以负数行体现，采购净额 = Σ已确认执行金额（含冲销负数），**不重复减退库**；
 * - 四类金额（采购/验收/发票/付款）分列，缺失一律 `null` 不填 `0`：
 *   `0` 是「财务确认没有钱」，`null` 是「该口径尚未同步」，前端渲染成「—」；
 * - 金额/数量一律字符串小数，禁止 `Number()` 相加；跨币种永不相加（后端刻意不下发 grandTotal）；
 * - ID 一律 `string`，雪花 ID 超 JS 安全整数。
 */

export type Id = string

/** 台账行 `availableActions` 已映射的动作码（未识别的动作页面上不渲染按钮） */
export type LedgerActionCode = 'VIEW' | 'REGISTER' | 'SYNC' | 'RECONCILE'

/** 发票口径提示，后端 `LedgerQueryServiceImpl.invoiceStatus()` 派生 */
export type LedgerInvoiceStatus = 'UNINVOICED' | 'PARTIAL' | 'INVOICED'

/** 与后端 `PurchaseLedgerVO` 一一对应 */
export interface PurchaseLedgerRow {
  /** 台账行主键 = 执行单 ID（视图无独立主键） */
  id: Id
  executionId: Id
  companyId: Id
  requestId?: Id
  taskId?: Id
  executionNo?: string
  supplierId?: Id
  supplierName?: string
  executorId?: Id
  executorName?: string
  /** yyyy-MM-dd */
  purchaseDate?: string
  /** yyyyMM */
  periodKey?: string
  currencyCode?: string
  /** 采购发生额（含冲销负数后的净额） */
  procurementAmount?: string | null
  /** 验收金额：无验收单为 null */
  acceptanceAmount?: string | null
  /** 发票登记金额：未开票为 null */
  invoiceAmount?: string | null
  /** 付款金额：财务未同步为 null，本模块不自行推算 */
  paymentAmount?: string | null
  /** REALTIME / SNAPSHOT / PROVISIONAL */
  amountBasis?: string
  /** DIRECT / AGREEMENT / ORDER */
  executionType?: string
  poRefNo?: string
  invoiceStatus?: LedgerInvoiceStatus | string
  /** 该行是否落在已结账期间（含预结） */
  periodClosed?: boolean
  availableActions?: LedgerActionCode[]

  /**
   * 视图未提供的展示位（后端合同缺口，主会话裁决中）：
   * 后端补齐前保持 undefined，页面渲染「—」，绝不伪造 0 或空串。
   */
  itemName?: string
  itemCategoryName?: string
  quantity?: string
}

/** 单币种汇总；金额缺失保持 null，不用 0 冒充 */
export interface LedgerCurrencyAmount {
  currencyCode: string
  procurementAmount?: string | null
  acceptanceAmount?: string | null
  invoiceAmount?: string | null
  paymentAmount?: string | null
  /** 冲销（退货）金额绝对值，仅分析列，不参与净额 */
  returnAmount?: string | null
  /** 未开票执行单笔数 */
  uninvoicedCount?: number | null
  rowCount?: number | null
}

/** 与后端 `LedgerSummaryVO` 一一对应（无跨币种合计字段） */
export interface LedgerSummary {
  companyId?: Id
  startPeriod?: string
  endPeriod?: string
  byCurrency?: LedgerCurrencyAmount[]
  /** 区间内已结账（预结/终结）期间 */
  closedPeriods?: string[]
  /** 取数时间 yyyy-MM-dd HH:mm:ss */
  dataAsOf?: string
  /** 缺失口径提示，如 PAYMENT_NOT_SYNCED */
  missingFlags?: string[]
}

/** 与后端 `dto/LedgerQuery` 一一对应（`uninvoicedOnly` 用 1 表示开启） */
export interface LedgerQueryParams {
  companyId: Id
  /** 执行单号 / 供应商名 模糊 */
  keyword?: string
  /** 单期间 yyyyMM；与区间同时出现时后端以单期间为准 */
  periodKey?: string
  startPeriod?: string
  endPeriod?: string
  supplierId?: Id
  executorId?: Id
  executionType?: string
  currencyCode?: string
  uninvoicedOnly?: number
  pageNum: number
  pageSize: number
}

export interface LedgerPage {
  rows: PurchaseLedgerRow[]
  total: number
}

// ---------------------------------------------------------------- 财务同步

/** `gad_finance_sync_log.sync_type`（后端白名单，其他值直接拒绝） */
export type FinanceSyncType = 'INVOICE' | 'PAYMENT' | 'PAYABLE' | 'LEDGER'

/** 同步状态：失败不改业务状态，缺字段进 missingFields，业务金额列仍为 null */
export type FinanceSyncStatus = 'SUCCESS' | 'PARTIAL' | 'FAILED' | 'MISSING'

/** 与后端 `FinanceSyncLogVO` 一一对应 */
export interface FinanceSyncLog {
  id: Id
  companyId?: Id
  syncBatchNo?: string
  /** 恒为 FMS */
  targetSystem?: string
  syncType?: FinanceSyncType | string
  periodKey?: string
  rowCount?: number | null
  status?: FinanceSyncStatus | string
  errorMessage?: string | null
  /** 缺失字段列表（服务端把逗号串拆开） */
  missingFields?: string[]
  dataAsOf?: string
  syncedBy?: Id
  syncedByName?: string
  syncedAt?: string
  remark?: string
  /** 本请求是否为幂等重放命中的原结果 */
  replayed?: boolean
}

// ---------------------------------------------------------------- 展示口径

export const EXECUTION_TYPE_LABELS: Record<string, string> = {
  DIRECT: '直接采购',
  AGREEMENT: '协议采购',
  ORDER: '下单采购'
}

export const EXECUTION_TYPE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'DIRECT', label: EXECUTION_TYPE_LABELS.DIRECT },
  { value: 'AGREEMENT', label: EXECUTION_TYPE_LABELS.AGREEMENT },
  { value: 'ORDER', label: EXECUTION_TYPE_LABELS.ORDER }
]

export const INVOICE_STATUS_LABELS: Record<string, string> = {
  UNINVOICED: '未开票',
  PARTIAL: '部分开票',
  INVOICED: '已开票'
}

export const AMOUNT_BASIS_LABELS: Record<string, string> = {
  REALTIME: '实时口径',
  SNAPSHOT: '结账快照',
  PROVISIONAL: '预结快照'
}

export const SYNC_TYPE_OPTIONS: Array<{ value: FinanceSyncType; label: string }> = [
  { value: 'INVOICE', label: '发票（INVOICE）' },
  { value: 'PAYMENT', label: '付款（PAYMENT）' },
  { value: 'PAYABLE', label: '应付（PAYABLE）' },
  { value: 'LEDGER', label: '台账汇总（LEDGER）' }
]

export const SYNC_TYPE_LABELS: Record<FinanceSyncType, string> = {
  INVOICE: '发票',
  PAYMENT: '付款',
  PAYABLE: '应付',
  LEDGER: '台账汇总'
}

export const SYNC_STATUS_LABELS: Record<FinanceSyncStatus, string> = {
  SUCCESS: '成功',
  PARTIAL: '部分成功',
  FAILED: '失败',
  MISSING: '数据缺失'
}

/** 后端 `missingFlags` / `missingFields` 已知编码；未知编码原样展示，不翻译瞎猜 */
export const MISSING_FLAG_LABELS: Record<string, string> = {
  PAYMENT_NOT_SYNCED: '付款口径未同步',
  PAYABLE_NOT_SYNCED: '应付口径未同步',
  INVOICE_NOT_SYNCED: '发票口径未同步',
  invoiceRegister: '发票登记数据缺失',
  ledgerRows: '台账行数据缺失',
  payableBalance: '应付余额缺失',
  paidAmount: '付款金额缺失',
  paymentDate: '付款日期缺失'
}

export const MISSING_FIELD_LABELS: Record<string, string> = MISSING_FLAG_LABELS

/** 服务端 `PAGE_MAX_SIZE = 200`（LedgerQueryServiceImpl），分页档位不得超出 */
export const LEDGER_PAGE_SIZE_MAX = 200

export const LEDGER_PAGE_SIZES = [10, 20, 50, 100]

/** 后端 `HISTORY_MAX_LIMIT = 100`（FinanceSyncServiceImpl） */
export const SYNC_HISTORY_LIMIT_MAX = 100
