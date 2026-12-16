/**
 * GAD-02.1.6 验收类型（对齐后端 `vo/AcceptanceVO`、`vo/AcceptanceLineVO`、`dto/AcceptanceUpsertRequest`）。
 *
 * 口径：
 * - 验收单实体表是 `gad_receipt`，前端仍称「验收」，字段名保留后端 `receipt*` 原名，不做二次改名；
 * - 三量恒等式 `receivedQty = qualifiedQty + unqualifiedQty` 由服务端强校验（GAD-02.1.6 §5.2），
 *   前端只做输入联动辅助，不替代校验；
 * - 不合格量走 `returnType = ACCEPTANCE_RETURN`，与领用退库 `STOCK_RETURN` 严格区分（D6）；
 * - `inboundStatus` 是入库维度（独立于 `status` 审核维度），入库完成前不可生成入库单。
 */

import type { Id } from './arrival'

export type { Id }

/** `gad_receipt.status`（审核维度状态机） */
export type AcceptanceStatus = 'DRAFT' | 'SUBMITTED' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED'

/** `gad_receipt.inbound_status`（入库维度） */
export type AcceptanceInboundStatus = 'NOT_INBOUND' | 'PARTIAL' | 'COMPLETED'

/** `gad_receipt_line.returnType`：只会出现验收退供，库存退库由退库切片写 */
export type AcceptanceReturnType = 'NONE' | 'ACCEPTANCE_RETURN'

/** `gad_receipt_line.lineStatus` */
export type AcceptanceLineStatus = 'PENDING' | 'ACCEPTED' | 'PARTIAL' | 'REJECTED' | 'CANCELLED'

/**
 * `gad_receipt.receipt_type`：与后端 `AcceptanceCommandServiceImpl.receiptType()` 白名单一致
 * （WAREHOUSE/DIRECT_DELIVERY/MIXED）。`PURCHASE` 是 `sourceType` 的取值，不是验收类型。
 */
export type ReceiptType = 'WAREHOUSE' | 'DIRECT_DELIVERY' | 'MIXED'

/** `gad_receipt_line.qualityResult`（录入白名单，缺省由服务端按合格量派生） */
export type AcceptanceQualityResult = 'QUALIFIED' | 'UNQUALIFIED' | 'WAIVED'

/** `gad_receipt_line.disposition`：录入只允许入库存放或直发交付，不合格量由服务端标记 RETURN */
export type AcceptanceDisposition = 'WAREHOUSE' | 'DIRECT_DELIVERY'

/** 后端 availableActions 验收动作码（后端不下发 VIEW） */
export type AcceptanceActionCode =
  | 'EDIT'
  | 'SUBMIT'
  | 'REVIEW'
  | 'REJECT'
  | 'INBOUND'
  | 'CANCEL'

/** 与后端 `AcceptanceVO` 字段一一对应 */
export interface SupplyAcceptance {
  id: Id
  companyId: Id
  receiptNo: string
  receiptDate?: string
  sourceType?: string
  arrivalId?: Id
  arrivalNo?: string
  taskId?: Id
  executionId?: Id
  requestId?: Id
  supplierId?: Id
  receiptType?: ReceiptType
  /** 是否需要非本人复核（'1'/'0'） */
  needReview?: string
  status: AcceptanceStatus
  submittedBy?: string
  submittedAt?: string
  inspectorId?: string
  inspectedAt?: string
  reviewResult?: string
  reviewComment?: string
  reviewerConfirmId?: string
  reviewerConfirmAt?: string
  inboundStatus?: AcceptanceInboundStatus
  closedFlag?: string
  totalQty?: string
  acceptedQty?: string
  rejectedQty?: string
  remark?: string
  version?: number
  createdBy?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
  lines?: AcceptanceLine[]
  availableActions?: AcceptanceActionCode[]
}

/** 与后端 `AcceptanceLineVO` 字段一一对应 */
export interface AcceptanceLine {
  id: Id
  receiptId: Id
  lineNo?: number
  requestLineId?: Id
  arrivalItemId?: Id
  executionItemId?: Id
  itemId?: Id
  itemCode?: string
  itemName?: string
  unitCode?: string
  orderedQty?: string
  receivedQty?: string
  qualifiedQty?: string
  unqualifiedQty?: string
  /** 超收量（服务端派生，不计入已购量链） */
  excessQty?: string
  returnType?: AcceptanceReturnType
  lineStatus?: AcceptanceLineStatus
  /** 已入库存量（入库确认回写） */
  inventoryQty?: string
  /** 可入库量 = qualifiedQty - inventoryQty（服务端派生） */
  inboundableQty?: string
  directDeliveryQty?: string
  unitPrice?: string
  amount?: string
  lotNo?: string
  qualityResult?: AcceptanceQualityResult
  /** 只读回显：不合格量服务端会落 REJECTED 处置，录入端不可选 */
  disposition?: AcceptanceDisposition | 'REJECTED'
  targetLocationId?: Id
  remark?: string
}

/** 明细录入（后端 `AcceptanceLineInput`）：三量并列提交，等式由服务端裁决 */
export interface AcceptanceLineInput {
  arrivalItemId: Id
  receivedQty: string
  qualifiedQty: string
  unqualifiedQty: string
  lotNo?: string
  qualityResult?: AcceptanceQualityResult
  disposition?: AcceptanceDisposition
  unitPrice?: string
  remark?: string
}

export interface AcceptanceUpsertPayload {
  companyId: Id
  version?: number
  /** 只能对存在待验明细的到货单发起验收 */
  arrivalId: Id
  receiptDate?: string
  receiptType?: ReceiptType
  receiverDeptId?: Id
  remark?: string
  lines: AcceptanceLineInput[]
}

export interface AcceptanceUpdatePayload extends AcceptanceUpsertPayload {
  id: Id
  version: number
}

export interface AcceptanceQueryParams {
  companyId: Id
  keyword?: string
  arrivalId?: Id
  taskId?: Id
  requestId?: Id
  status?: string
  inboundStatus?: string
  receiptDateFrom?: string
  receiptDateTo?: string
  pageNum: number
  pageSize: number
}

export interface AcceptancePage {
  rows: SupplyAcceptance[]
  total: number
}

// ---------------------------------------------------------------- 展示口径

export const ACCEPTANCE_STATUS_LABELS: Record<AcceptanceStatus, string> = {
  DRAFT: '草稿',
  SUBMITTED: '待复核',
  ACCEPTED: '复核通过',
  REJECTED: '复核驳回',
  CANCELLED: '已作废'
}

export const ACCEPTANCE_INBOUND_STATUS_LABELS: Record<AcceptanceInboundStatus, string> = {
  NOT_INBOUND: '未入库',
  PARTIAL: '部分入库',
  COMPLETED: '入库完成'
}

export const ACCEPTANCE_LINE_STATUS_LABELS: Record<AcceptanceLineStatus, string> = {
  PENDING: '待验',
  ACCEPTED: '合格',
  PARTIAL: '部分合格',
  REJECTED: '不合格',
  CANCELLED: '已作废'
}

export const RECEIPT_TYPE_LABELS: Record<ReceiptType, string> = {
  WAREHOUSE: '入库存放',
  DIRECT_DELIVERY: '直发交付',
  MIXED: '混合（入库+直发）'
}

export const RECEIPT_TYPE_OPTIONS: Array<{ value: ReceiptType; label: string }> = [
  { value: 'WAREHOUSE', label: RECEIPT_TYPE_LABELS.WAREHOUSE },
  { value: 'DIRECT_DELIVERY', label: RECEIPT_TYPE_LABELS.DIRECT_DELIVERY },
  { value: 'MIXED', label: RECEIPT_TYPE_LABELS.MIXED }
]

export const ACCEPTANCE_QUALITY_OPTIONS: Array<{ value: AcceptanceQualityResult; label: string }> = [
  { value: 'QUALIFIED', label: '合格' },
  { value: 'UNQUALIFIED', label: '不合格' },
  { value: 'WAIVED', label: '让步接收' }
]

/** 录入可选处置方式（REJECTED 由服务端按不合格量落值，不给前端选） */
export const ACCEPTANCE_DISPOSITION_OPTIONS: Array<{ value: AcceptanceDisposition; label: string }> = [
  { value: 'WAREHOUSE', label: '入库存放' },
  { value: 'DIRECT_DELIVERY', label: '直发交付' }
]

export const ACCEPTANCE_DISPOSITION_LABELS: Record<AcceptanceDisposition | 'REJECTED', string> = {
  WAREHOUSE: '入库存放',
  DIRECT_DELIVERY: '直发交付',
  REJECTED: '不合格退回（ACCEPTANCE_RETURN）'
}
