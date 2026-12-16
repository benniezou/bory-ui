/**
 * GAD-02.1.3 行政请购（采购申请）类型（前端契约以后端 VO/DTO 为唯一来源）。
 *
 * 口径（见 `vo/RequisitionVO`、`dto/RequisitionUpsertRequest`、`dto/RequisitionQuery`）：
 * - ID 一律 string：雪花 ID 超出 JS 安全整数范围；
 * - 金额/数量是字符串小数（后端 `BigDecimal.toPlainString()`），前端不做 number 往返；
 * - 双状态并存：`status`（业务维度，权威）× `reviewStatus`（审核维度），
 *   APPROVED 只代表审核结论，列表展示以业务态为准；
 * - `availableActions` 是纯字符串数组（后端 SupplyActions 常量），按钮显隐只认它；
 * - 单号/申请人/预估总额由服务端写入（RQ-E12），请求类型不提供这些字段。
 */

export type Id = string

/** `gad_purchase_request.status`（业务维度，DB enum 权威） */
export type RequisitionStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'RETURNED'
  | 'CANCELLED'
  | 'ORDERING'
  | 'PARTIAL_RECEIVED'
  | 'COMPLETED'

/** `gad_purchase_request.review_status`（审核维度） */
export type RequisitionReviewStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'RETURNED'
  | 'WITHDRAWN'

/** 后端 availableActions 动作码（请购切片会用到的子集） */
export type RequisitionActionCode =
  | 'VIEW'
  | 'EDIT'
  | 'SUBMIT'
  | 'WITHDRAW'
  | 'REVIEW'
  | 'REJECT'
  | 'CHANGE'
  | 'CANCEL'
  | 'CLOSE'

export type RequisitionPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'

export type RequisitionDemandType = 'BASIC' | 'DEMAND' | 'COST'

export type RequisitionBudgetState =
  | 'NOT_CHECKED'
  | 'CHECKED_PASS'
  | 'CHECKED_FAIL'
  | 'BUDGET_MISSING'

/** 变更类型（02.1.3 §6）：BASIC 不返审，DEMAND/COST 返审 */
export type RequisitionChangeType = 'BASIC' | 'DEMAND' | 'COST'

export type RequisitionLineType = 'STOCK' | 'DELIVERY' | 'NON_STOCK'

export type RequisitionLineStatus =
  | 'PENDING'
  | 'ORDERED'
  | 'PARTIAL'
  | 'COMPLETED'
  | 'CANCELLED'

/** 与后端 `RequisitionLineVO` 一一对应（数量链只读，回写以库内为准） */
export interface RequisitionLine {
  id: Id
  requestId: Id
  lineNo?: number
  itemId?: Id
  itemCode?: string
  itemName?: string
  categoryId?: Id
  categoryName?: string
  itemType?: string
  inventoryControl?: number
  qualityControl?: number
  needReview?: string
  specification?: string
  lineType?: RequisitionLineType
  unitCode?: string
  stockUnitCode?: string
  conversionFactor?: string
  requestedQty?: string
  approvedQty?: string
  assignedQty?: string
  purchasedQty?: string
  orderedQty?: string
  receivedQty?: string
  stockedQty?: string
  deliveredQty?: string
  cancelledQty?: string
  estimatedPrice?: string
  estimatedAmount?: string
  taxRate?: string
  preferredSupplierId?: Id
  purchaseOrderRef?: string
  purchaseOrderId?: Id
  lineStatus?: RequisitionLineStatus
  deliveryProgress?: 'NONE' | 'PARTIAL' | 'FULL'
  remark?: string
  createdAt?: string
  updatedAt?: string
}

/** 与后端 `RequisitionVO` 一一对应 */
export interface SupplyRequisition {
  id: Id
  companyId: Id
  requestNo?: string
  requestDate?: string
  applicantId?: Id
  applicantDeptId?: Id
  requestReason?: string
  requiredDate?: string
  deliveryLocationId?: Id
  deliveryAddressSnapshot?: string
  receiverName?: string
  receiverPhone?: string
  attachmentRefs?: string
  budgetState?: RequisitionBudgetState
  budgetRef?: string
  costCenterId?: Id
  projectRef?: string
  priority?: RequisitionPriority
  demandType?: RequisitionDemandType
  estimatedAmount?: string
  currencyCode?: string
  status: RequisitionStatus
  reviewStatus: RequisitionReviewStatus
  changeCount?: number
  lastChangeType?: RequisitionChangeType
  closedFlag?: string
  closedBy?: Id
  closedAt?: string
  closeReason?: string
  submittedBy?: Id
  submittedAt?: string
  reviewerId?: Id
  reviewedAt?: string
  reviewResult?: 'APPROVED' | 'REJECTED' | 'RETURNED'
  reviewComment?: string
  cancelledBy?: Id
  cancelledAt?: string
  cancelReason?: string
  remark?: string
  version?: number
  createdBy?: Id
  createdAt?: string
  updatedBy?: Id
  updatedAt?: string
  lines?: RequisitionLine[]
  availableActions?: RequisitionActionCode[]
}

/** 列表查询条件（`dto/RequisitionQuery`） */
export interface RequisitionQueryParams {
  pageNum: number
  pageSize: number
  companyId?: Id
  keyword?: string
  status?: RequisitionStatus
  reviewStatus?: RequisitionReviewStatus
  applicantId?: Id
  applicantDeptId?: Id
  demandType?: RequisitionDemandType
  priority?: RequisitionPriority
  startDate?: string
  endDate?: string
}

export interface RequisitionPage {
  rows: SupplyRequisition[]
  total: number
}

/** 明细行入参（`dto/RequisitionLineInput`；变更时回传 id 保留数量链） */
export interface RequisitionLinePayload {
  id?: Id
  itemId: Id
  requestedQty: string
  unitCode?: string
  stockUnitCode?: string
  conversionFactor?: string
  lineType?: RequisitionLineType
  estimatedPrice?: string
  taxRate?: string
  preferredSupplierId?: Id
  remark?: string
}

/** 草稿保存 / 变更请求（`dto/RequisitionUpsertRequest` 服务端接受的部分） */
export interface RequisitionUpsertPayload {
  companyId: Id
  requestDate?: string
  requiredDate?: string
  requestReason?: string
  deliveryLocationId?: Id
  deliveryAddressSnapshot?: string
  receiverName?: string
  receiverPhone?: string
  attachmentRefs?: string
  budgetState?: RequisitionBudgetState
  budgetRef?: string
  costCenterId?: Id
  projectRef?: string
  priority?: RequisitionPriority
  demandType?: RequisitionDemandType
  currencyCode?: string
  remark?: string
  lines?: RequisitionLinePayload[]
}

/** 修改请求：id 走路径，version 必传（409/并发冲突需刷新重试） */
export interface RequisitionUpdatePayload extends RequisitionUpsertPayload {
  version: number
}

/** 变更请求：changeType/changeReason 必填 */
export interface RequisitionChangePayload extends RequisitionUpdatePayload {
  changeType: RequisitionChangeType
  changeReason: string
}

export const REQUISITION_STATUS_LABELS: Record<RequisitionStatus, string> = {
  DRAFT: '草稿',
  SUBMITTED: '待审核',
  APPROVED: '审核通过',
  REJECTED: '已驳回',
  RETURNED: '变更返审',
  CANCELLED: '已取消',
  ORDERING: '采购中',
  PARTIAL_RECEIVED: '部分收货',
  COMPLETED: '已完结'
}

export const REQUISITION_REVIEW_STATUS_LABELS: Record<RequisitionReviewStatus, string> = {
  DRAFT: '未提交',
  SUBMITTED: '待审核',
  APPROVED: '已通过',
  REJECTED: '已驳回',
  RETURNED: '已退回',
  WITHDRAWN: '已撤回'
}

export const REQUISITION_PRIORITY_OPTIONS: Array<{ value: RequisitionPriority; label: string }> = [
  { value: 'LOW', label: '低' },
  { value: 'NORMAL', label: '普通' },
  { value: 'HIGH', label: '高' },
  { value: 'URGENT', label: '紧急' }
]

export const REQUISITION_DEMAND_TYPE_OPTIONS: Array<{ value: RequisitionDemandType; label: string }> = [
  { value: 'BASIC', label: '基础保障' },
  { value: 'DEMAND', label: '需求类' },
  { value: 'COST', label: '降本类' }
]

export const REQUISITION_ACTION_LABELS: Record<RequisitionActionCode, string> = {
  VIEW: '详情',
  EDIT: '编辑',
  SUBMIT: '提交',
  WITHDRAW: '撤回',
  REVIEW: '通过',
  REJECT: '驳回',
  CHANGE: '变更',
  CANCEL: '取消',
  CLOSE: '关闭'
}
