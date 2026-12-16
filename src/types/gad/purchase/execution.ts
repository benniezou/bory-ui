/**
 * GAD-02.1.5 采购执行类型（前端契约以后端 VO/DTO 为唯一来源）。
 *
 * 口径（见 `vo/PurchaseExecutionVO`、`dto/PurchaseExecutionUpsertRequest`）：
 * - 金额链各要素独立存储不混算：执行单 amount（Σ 行金额，服务端算）与 taxAmount 分列；
 *   税额缺失为 null（不写 0）；行 amount = purchasedQty × unitPrice（服务端派生）；
 * - 红冲为独立负数 CONFIRMED 执行单（reversalOfId 指向原单），原单转 REVERSED 不覆盖；
 *   仅支持整单红冲，且一单一次；
 * - 直接采购（DIRECT）由服务端做三重校验 + 拆单三式，拒绝信息标明触发规则；
 *   通过留痕写 splitCheckNote，前端只展示不可编辑；
 * - 按钮显隐只认 `availableActions`，前端不推断状态机。
 */

import type { Id } from '@/types/gad/purchase/item'

export type { Id }

/** `gad_purchase_execution.status` */
export type ExecutionStatus = 'DRAFT' | 'SUBMITTED' | 'CONFIRMED' | 'CANCELLED' | 'REVERSED'

/** 执行方式：直接采购 / 协议 / 下单 */
export type ExecutionType = 'DIRECT' | 'AGREEMENT' | 'ORDER'

/** 授权依据 */
export type AuthorizationBasis = 'CONTRACT' | 'ROLE_LIMIT' | 'CATEGORY_LIMIT' | 'PURCHASE_PLAN'

/** 行类型（与请购明细一致） */
export type ExecutionLineType = 'STOCK' | 'DELIVERY' | 'NON_STOCK'

/** 订单回填状态 */
export type PoSyncStatus = 'NOT_APPLICABLE' | 'PENDING' | 'SYNCED'

/** 后端 availableActions 动作码 */
export type ExecutionActionCode =
  | 'VIEW'
  | 'EDIT'
  | 'SUBMIT'
  | 'CONFIRM'
  | 'RETURN'
  | 'CANCEL'
  | 'REVERSE'
  | 'LINK_ORDER'

/** 执行明细（`PurchaseExecutionItemVO`） */
export interface PurchaseExecutionItem {
  id: Id
  executionId: Id
  taskItemId: Id
  requestLineId?: Id
  itemId?: Id
  itemCodeSnapshot?: string
  itemNameSnapshot?: string
  specificationSnapshot?: string
  unitCode?: string
  stockUnitCode?: string
  conversionFactor?: string
  purchasedQty?: string
  /** qty × conversionFactor（服务端派生，红冲为负） */
  stockQty?: string
  unitPrice?: string
  amount?: string
  currencyCode?: string
  supplierItemCode?: string
  lineType?: ExecutionLineType
  remark?: string
}

/** 与后端 `PurchaseExecutionVO` 字段一一对应 */
export interface SupplyPurchaseExecution {
  id: Id
  companyId: Id
  executionNo: string
  taskId: Id
  taskNoSnapshot?: string
  requestId?: Id
  executionType: ExecutionType
  authorizationBasis?: AuthorizationBasis
  supplierId?: Id
  supplierNameSnapshot?: string
  executorId?: Id
  executorName?: string
  purchaseDate?: string
  amount?: string
  /** 财务要素，缺失为 null（不写 0） */
  taxAmount?: string | null
  currencyCode?: string
  status: ExecutionStatus
  poSyncStatus?: PoSyncStatus
  poRefNo?: string
  confirmedBy?: string
  confirmedAt?: string
  rejectReason?: string
  /** 红冲单指向原单 */
  reversalOfId?: Id
  reverseReason?: string
  splitCheckNote?: string
  attachmentRefs?: string[]
  remark?: string
  version?: number
  createdBy?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
  items?: PurchaseExecutionItem[]
  availableActions?: ExecutionActionCode[]
}

/** 列表查询条件（`dto/PurchaseExecutionQuery`） */
export interface ExecutionQueryParams {
  pageNum: number
  pageSize: number
  companyId?: Id
  keyword?: string
  taskId?: Id
  requestId?: Id
  supplierId?: Id
  executionType?: ExecutionType
  status?: ExecutionStatus
  executorId?: Id
  dateFrom?: string
  dateTo?: string
  onlyMine?: boolean
}

export interface ExecutionPage {
  rows: SupplyPurchaseExecution[]
  total: number
}

/** 明细行入参（`dto/PurchaseExecutionItemInput`；快照/金额由服务端从任务行派生） */
export interface ExecutionItemPayload {
  taskItemId: Id
  purchasedQty: string
  unitPrice: string
  supplierItemCode?: string
  lineType?: ExecutionLineType
  remark?: string
}

/** 登记/修改请求（`dto/PurchaseExecutionUpsertRequest`） */
export interface ExecutionUpsertPayload {
  companyId: Id
  taskId: Id
  executionType: ExecutionType
  authorizationBasis?: AuthorizationBasis
  supplierId: Id
  /** 缺省取当前登录人 */
  executorId?: Id
  purchaseDate?: string
  taxAmount?: string
  currencyCode?: string
  attachmentRefs?: string[]
  remark?: string
  items: ExecutionItemPayload[]
}

export interface ExecutionUpdatePayload extends ExecutionUpsertPayload {
  version: number
}

export const EXECUTION_STATUS_OPTIONS: Array<{ value: ExecutionStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'SUBMITTED', label: '已提交' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'CANCELLED', label: '已取消' },
  { value: 'REVERSED', label: '已红冲' }
]

export const EXECUTION_TYPE_OPTIONS: Array<{ value: ExecutionType; label: string }> = [
  { value: 'DIRECT', label: '直接采购' },
  { value: 'AGREEMENT', label: '协议采购' },
  { value: 'ORDER', label: '下单采购' }
]
