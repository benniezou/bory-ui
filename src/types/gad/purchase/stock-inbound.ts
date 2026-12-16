/**
 * GAD-02.1.7 行政库存入库类型（对齐后端 `vo/StockInboundVO`、`vo/StockInboundLineVO`、`dto/StockInboundUpsertRequest`）。
 *
 * 口径：
 * - 入库单只能由「已过审核维度的验收单」（`status = ACCEPTED`）生成，服务端二次校验来源单据状态；
 * - 提交人 ≠ 确认人（自审禁止，服务端按 `operator_id` 比对并拒绝）；
 * - 确认后同事务落 `gad_stock_balance` + `gad_stock_transaction`，前端不拼装数量，只回读；
 * - `status` 是业务态，`reviewStatus` 是确认维度，两列分列展示（D7 口径）。
 */

import type { Id } from './arrival'

export type { Id }

/** `gad_stock_inbound.status` */
export type StockInboundStatus = 'DRAFT' | 'CONFIRMED' | 'CANCELLED' | 'REVERSED'

/** `gad_stock_inbound.review_status` */
export type StockInboundReviewStatus = 'NOT_REQUIRED' | 'PENDING' | 'APPROVED' | 'REJECTED'

/** 后端 availableActions 入库动作码（提交/确认/驳回/取消各走独立端点） */
export type StockInboundActionCode = 'SUBMIT' | 'CONFIRM' | 'REJECT' | 'CANCEL'

/** 与后端 `StockInboundVO` 字段一一对应 */
export interface StockInbound {
  id: Id
  companyId: Id
  inboundNo: string
  receiptId: Id
  receiptNo?: string
  /** 兼容字段：来源验收单 ID（与 receiptId 同值） */
  acceptanceId?: Id
  taskId?: Id
  requestId?: Id
  inboundDate?: string
  status: StockInboundStatus
  reviewStatus: StockInboundReviewStatus
  operatorId?: string
  reviewerId?: string
  reviewedAt?: string
  confirmedBy?: string
  confirmedAt?: string
  totalQty?: string
  remark?: string
  version?: number
  createdAt?: string
  lines?: StockInboundLine[]
  availableActions?: StockInboundActionCode[]
}

/** 与后端 `StockInboundLineVO` 字段一一对应 */
export interface StockInboundLine {
  id: Id
  inboundId: Id
  lineNo?: number
  receiptLineId: Id
  requestLineId?: Id
  itemId?: Id
  itemCode?: string
  itemName?: string
  /** 验收单位 */
  unitCode?: string
  /** 库存单位 */
  stockUnitCode?: string
  /** 1 验收单位 = conversionFactor 库存单位 */
  conversionFactor?: string
  locationId?: Id
  lotNo?: string
  /** 入库数量（验收单位口径） */
  inboundQty?: string
  /** 库存单位单价 */
  unitCost?: string
  amount?: string
}

/** 明细录入（后端 `StockInboundUpsertRequest.Line`）：不传则整单可入库量一次入完 */
export interface StockInboundLineInput {
  receiptLineId: Id
  inboundQty: string
}

export interface StockInboundUpsertPayload {
  companyId: Id
  version?: number
  receiptId: Id
  inboundDate?: string
  remark?: string
  lines?: StockInboundLineInput[]
}

export interface StockInboundQueryParams {
  companyId: Id
  keyword?: string
  receiptId?: Id
  taskId?: Id
  requestId?: Id
  status?: string
  reviewStatus?: string
  inboundDateFrom?: string
  inboundDateTo?: string
  pageNum: number
  pageSize: number
}

export interface StockInboundPage {
  rows: StockInbound[]
  total: number
}
