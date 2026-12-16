/**
 * GAD-02.1.8 月度结账 + 对账差异类型（对齐后端 `vo/MonthCloseVO`、
 * `vo/MonthCloseSnapshotVO`、`vo/ReconciliationDiffVO` 与对应 DTO）。
 *
 * 口径（与 `types/gad/purchase/arrival.ts` 一致）：
 * - ID 一律 string（雪花 ID 超 JS 安全整数）；金额/数量用字符串小数，禁止 Number() 相加；
 * - 跨币种不相加，null → 「—」不显示 0（财务付款缺失是 null，不是 0）；
 * - 双状态轨分列：status（审批态 DRAFT/SUBMITTED/REVIEWED/REJECTED）× closeState（生命周期）；
 * - 按钮显隐只认后端 availableActions，前端不自算状态机。
 */

export type Id = string

// ---------------------------------------------------------------- 月度结账批次

/** 批次类型（PROVISIONAL 预结 / FINAL 终结）。 */
export type MonthCloseBatchType = 'PROVISIONAL' | 'FINAL'

/** 审批态。 */
export type MonthCloseStatus = 'DRAFT' | 'SUBMITTED' | 'REVIEWED' | 'REJECTED'

/** 批次生命周期（重跑保留旧批次只置 SUPERSEDED）。 */
export type MonthCloseState = 'PROVISIONAL' | 'FINAL' | 'SUPERSEDED' | 'CANCELLED'

/** 后端 availableActions 结账动作码。 */
export type MonthCloseActionCode = 'VIEW' | 'SUBMIT' | 'REVIEW' | 'RUN' | 'CANCEL' | 'REOPEN'

/** 快照类型（分签展示）。 */
export type MonthCloseSnapshotType =
  | 'LEDGER_SUMMARY'
  | 'DIMENSION'
  | 'SUPPLIER'
  | 'ITEM'
  | 'CATEGORY'

/** 与后端 `MonthCloseVO` 字段一一对应。 */
export interface SupplyMonthClose {
  id: Id
  companyId: Id
  closeNo: string
  periodKey: string
  batchType?: MonthCloseBatchType
  status?: MonthCloseStatus
  closeState?: MonthCloseState
  /** 期间是否已锁（PROVISIONAL 与 FINAL 都锁写）。 */
  periodLocked?: boolean
  procurementAmount?: string | null
  acceptanceAmount?: string | null
  invoiceAmount?: string | null
  /** 财务未同步时为 null，不是 0。 */
  paymentAmount?: string | null
  diffAmount?: string | null
  currencyCode?: string
  dataMissingFlags?: string[]
  dataAsOf?: string
  submittedBy?: string
  submittedByName?: string
  submittedAt?: string
  reviewedBy?: string
  reviewedByName?: string
  reviewedAt?: string
  reviewOpinion?: string
  reopenedBy?: string
  reopenedByName?: string
  reopenedAt?: string
  reopenReason?: string
  supersededById?: Id
  snapshotCount?: number
  remark?: string
  version?: number
  availableActions?: MonthCloseActionCode[]
}

/** 与后端 `MonthCloseSnapshotVO` 字段一一对应（冻结当时多维金额）。 */
export interface MonthCloseSnapshot {
  id: Id
  closeId: Id
  periodKey: string
  snapshotType: MonthCloseSnapshotType
  /** 维度键值（供应商/人员/类别/物品），服务端已解析。 */
  dimension?: Record<string, unknown>
  procurementAmount?: string | null
  acceptanceAmount?: string | null
  invoiceAmount?: string | null
  paymentAmount?: string | null
  rowCount?: number
  createdAt?: string
}

export interface MonthCloseQueryParams {
  companyId: Id
  periodKey?: string
  status?: string
  closeState?: string
  batchType?: string
  /** 1 含历史批次（被取代、已取消），默认只出当前有效批次。 */
  includeHistory?: number
  pageNum: number
  pageSize: number
}

export interface MonthClosePage {
  rows: SupplyMonthClose[]
  total: number
}

/** 结账写动作入参（后端 `MonthCloseUpsertRequest`）：各动作各校验各的必填项。 */
export interface MonthCloseUpsertPayload {
  companyId: Id
  /** run 时留空；review/reopen/cancel 走路径 id 由 api 注入。 */
  id?: Id
  periodKey?: string
  batchType?: MonthCloseBatchType
  /** 审核结论，仅 review 使用。 */
  approved?: boolean
  /** 审核意见：驳回必填。 */
  opinion?: string
  /** 反结账 / 取消原因：必填。 */
  reason?: string
  remark?: string
  /** 乐观锁版本（后端 submit 走 query，其余 body）。 */
  version?: number
}

// ---------------------------------------------------------------- 对账差异

/** 差异状态（OPEN/CARRY_FORWARD/PROCESSING/ESCALATED/CLOSED）。 */
export type ReconciliationDiffStatus =
  | 'OPEN'
  | 'CARRY_FORWARD'
  | 'PROCESSING'
  | 'ESCALATED'
  | 'CLOSED'

/** 差异类型（左右口径组合）。 */
export type ReconciliationDiffType =
  | 'PROCUREMENT_VS_ACCEPTANCE'
  | 'ACCEPTANCE_VS_INVOICE'
  | 'INVOICE_VS_PAYMENT'
  | 'EXECUTION_MISSING'

/** 后端 availableActions 差异动作码。 */
export type ReconciliationActionCode = 'VIEW' | 'EDIT' | 'PROCESS' | 'CLOSE'

/** 与后端 `ReconciliationDiffVO` 字段一一对应。 */
export interface ReconciliationDiff {
  id: Id
  companyId: Id
  diffNo: string
  /** 差异归属期。 */
  periodKey: string
  /** 当前滚动到的期间。 */
  currentPeriodKey?: string
  diffType?: ReconciliationDiffType
  diffTypeName?: string
  dimension?: Record<string, unknown>
  sourceBusinessType?: string
  sourceBusinessId?: Id
  leftAmount?: string | null
  /** 财务侧缺失时为 null。 */
  rightAmount?: string | null
  diffAmount?: string | null
  currencyCode?: string
  status?: ReconciliationDiffStatus
  carryPeriods?: number
  /** 是否已到升级阈值（前端提示「即将升级」）。 */
  escalateWarning?: boolean
  handlerId?: Id
  handlerName?: string
  escalatedAt?: string
  closeReason?: string
  closedBy?: string
  closedByName?: string
  closedAt?: string
  exceptionId?: Id
  exceptionNo?: string
  exceptionStatus?: string
  createdBy?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
  version?: number
  availableActions?: ReconciliationActionCode[]
}

export interface ReconciliationQueryParams {
  companyId: Id
  periodKey?: string
  currentPeriodKey?: string
  status?: string
  diffType?: string
  /** 1 只出超期（升级）差异。 */
  overdueOnly?: number
  pageNum: number
  pageSize: number
}

export interface ReconciliationPage {
  rows: ReconciliationDiff[]
  total: number
}

/** 登记 / 更正 / 处理 / 关闭入参（后端 `ReconciliationDiffUpsertRequest`）。 */
export interface ReconciliationDiffUpsertPayload {
  companyId: Id
  id?: Id
  periodKey: string
  diffType: ReconciliationDiffType
  /** 维度快照 JSON，空则服务端按来源拼。 */
  dimensionJson?: string
  sourceBusinessType?: string
  sourceBusinessId?: Id
  /** 字符串小数，服务端转 BigDecimal；跨币种不相减。 */
  leftAmount: string
  /** 财务侧缺失保持 undefined（落库 null，不填 0）。 */
  rightAmount?: string
  currencyCode: string
  handlerId?: Id
  /** 关闭必填处理结论。 */
  closeReason?: string
  remark?: string
  version?: number
}

// ---------------------------------------------------------------- 展示口径

export const MONTH_CLOSE_STATUS_LABELS: Record<MonthCloseStatus, string> = {
  DRAFT: '草稿',
  SUBMITTED: '已提交',
  REVIEWED: '已复核',
  REJECTED: '已驳回'
}

export const MONTH_CLOSE_STATE_LABELS: Record<MonthCloseState, string> = {
  PROVISIONAL: '预结生效',
  FINAL: '终结生效',
  SUPERSEDED: '已被取代',
  CANCELLED: '已取消'
}

export const MONTH_CLOSE_BATCH_TYPE_LABELS: Record<MonthCloseBatchType, string> = {
  PROVISIONAL: '预结',
  FINAL: '终结'
}

export const MONTH_CLOSE_ACTION_LABELS: Record<MonthCloseActionCode, string> = {
  VIEW: '快照',
  SUBMIT: '提交',
  REVIEW: '复核',
  RUN: '重跑快照',
  CANCEL: '取消',
  REOPEN: '反结账'
}

export const SNAPSHOT_TYPE_LABELS: Record<MonthCloseSnapshotType, string> = {
  LEDGER_SUMMARY: '台账汇总',
  DIMENSION: '综合维度',
  SUPPLIER: '供应商',
  ITEM: '物品',
  CATEGORY: '分类'
}

/** 结账快照分签的固定展示顺序（后端返回什么展示什么，缺项不占签）。 */
export const SNAPSHOT_TYPE_ORDER: MonthCloseSnapshotType[] = [
  'LEDGER_SUMMARY',
  'DIMENSION',
  'SUPPLIER',
  'ITEM',
  'CATEGORY'
]

export const DIFF_STATUS_LABELS: Record<ReconciliationDiffStatus, string> = {
  OPEN: '待处理',
  CARRY_FORWARD: '滚动中',
  PROCESSING: '处理中',
  ESCALATED: '已升级',
  CLOSED: '已关闭'
}

export const DIFF_TYPE_LABELS: Record<ReconciliationDiffType, string> = {
  PROCUREMENT_VS_ACCEPTANCE: '采购 vs 验收',
  ACCEPTANCE_VS_INVOICE: '验收 vs 发票',
  INVOICE_VS_PAYMENT: '发票 vs 付款',
  EXECUTION_MISSING: '执行缺失'
}

export const RECONCILIATION_ACTION_LABELS: Record<ReconciliationActionCode, string> = {
  VIEW: '详情',
  EDIT: '修改',
  PROCESS: '开始处理',
  CLOSE: '关闭'
}

/** 差异滚动升级阈值：连续超 3 期由服务端升级并自动生成异常工单。 */
export const DIFF_ESCALATE_PERIODS = 3
