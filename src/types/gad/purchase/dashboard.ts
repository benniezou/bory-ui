/**
 * GAD-02 采购看板前端契约（唯一来源：后端 `SupplyDashboardTodoVO` / `SupplyDashboardAmountVO`）。
 *
 * 口径（与后端逐字段对齐，勿自行加工）：
 * - ID 一律 string；`dataTime` 为后端 `yyyy-MM-dd HH:mm:ss` 数据时点；
 * - 待办计数全部是 `number | null`：**null = 当前用户无该单据查询权限，
 *   页面必须渲染「无权查看」，绝不能折叠成 0**（漏 0 会被当成"没有待办"）；
 * - `deniedCodes` 是后端权限收窄审计结果，编码命中即对应卡片无权（双保险，与 null 同判）；
 * - 金额四类（采购/验收/发票/付款）是**字符串小数**（`BigDecimal.toPlainString()`），
 *   null 表示该币种下确实没有数据（尤其付款缺失不能显示成 0）；跨币种永不相加；
 * - `ledgerRows / invoiceRows / paymentRows` 为行数，用于金额卡片的发票/付款覆盖率。
 */

export type Id = string

/** 后端拒绝编码（与 `SupplyDashboardTodoVO.deniedCodes` 注释一致） */
export type SupplyDeniedCode =
  | 'itemConfirm'
  | 'requisitionReview'
  | 'taskAssign'
  | 'taskQuery'
  | 'executionConfirm'
  | 'acceptanceReview'
  | 'stockInbound'
  | 'stockConfirm'
  | 'exceptionQuery'
  | 'ledgerReconcile'
  | 'closeList'

/** 待办计数字段名（`taskQuery` 同时管进行中两卡，`exceptionQuery` 同时管异常两卡） */
export type TodoCountKey =
  | 'pendingConfirmItemCount'
  | 'pendingReviewRequestCount'
  | 'unassignedTaskCount'
  | 'inProgressTaskCount'
  | 'myInProgressTaskCount'
  | 'pendingConfirmExecutionCount'
  | 'pendingAcceptanceCount'
  | 'pendingInboundCount'
  | 'pendingInboundReviewCount'
  | 'openExceptionCount'
  | 'myOpenExceptionCount'
  | 'openReconciliationDiffCount'
  | 'escalatedReconciliationDiffCount'
  | 'openMonthCloseCount'

/** 与后端 `SupplyDashboardTodoVO` 字段一一对应（GET /gad/supply/dashboard/todos） */
export interface SupplyDashboardTodo {
  companyId: Id
  /** 数据时点 yyyy-MM-dd HH:mm:ss */
  dataTime: string
  /** 无权编码集合；未识别的新编码按原样字符串处理 */
  deniedCodes: string[]
  pendingConfirmItemCount: number | null
  pendingReviewRequestCount: number | null
  unassignedTaskCount: number | null
  inProgressTaskCount: number | null
  myInProgressTaskCount: number | null
  pendingConfirmExecutionCount: number | null
  pendingAcceptanceCount: number | null
  pendingInboundCount: number | null
  pendingInboundReviewCount: number | null
  openExceptionCount: number | null
  myOpenExceptionCount: number | null
  openReconciliationDiffCount: number | null
  escalatedReconciliationDiffCount: number | null
  openMonthCloseCount: number | null
}

/** 与后端 `SupplyDashboardAmountVO` 字段一一对应（GET /gad/supply/dashboard/amounts，按币种分组） */
export interface SupplyDashboardAmount {
  currencyCode: string
  /** 采购净额（含冲销负数），不减退库；null = 该币种无数据，不是 0 */
  procurementAmount: string | null
  acceptanceAmount: string | null
  invoiceAmount: string | null
  paymentAmount: string | null
  ledgerRows: number | null
  invoiceRows: number | null
  paymentRows: number | null
}
