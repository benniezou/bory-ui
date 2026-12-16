/**
 * GAD-02.1.4 采购任务分派类型（前端契约以后端 VO/DTO 为唯一来源）。
 *
 * 口径（见 `vo/PurchaseTaskVO`、`dto/PurchaseTaskUpsertRequest`）：
 * - ID 一律 string：雪花 ID 超出 JS 安全整数范围；数量/金额为字符串小数；
 * - 双状态并列：`status`（业务轨）+ `acceptStatus`/`confirmStatus`（复核轨），
 *   变更复核 `reviewStatus` 在 changes 行上；APPROVED ≠ 业务生效；
 * - 按钮显隐只认 `availableActions`（后端状态矩阵 + 数据范围计算），前端不推断状态机；
 * - 任务行锚定请购明细（一行一 requestLineId），`executedQty` 为服务端派生净额（只读）。
 */

import type { Id } from '@/types/gad/purchase/item'

export type { Id }

/** `gad_purchase_task.status`（业务轨） */
export type TaskStatus =
  | 'DRAFT'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'PARTIAL_COMPLETED'
  | 'COMPLETED'
  | 'CLOSED'
  | 'CANCELLED'

/** 受理复核轨（负责人对分派本身的接受） */
export type TaskAcceptStatus = 'PENDING' | 'PARTIAL' | 'ACCEPTED' | 'REJECTED'

/** 结果确认复核轨 */
export type TaskConfirmStatus = 'NOT_CHECKED' | 'PENDING' | 'CONFIRMED' | 'REJECTED'

/** 变更申请复核结论（APPROVED 仅落结论，生效需走改派/编辑动作端点） */
export type TaskChangeReviewStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

/** 变更类型（02.1.4 §8） */
export type TaskChangeType = 'QTY' | 'ITEM' | 'SUPPLIER' | 'DATE' | 'OTHER'

/** 后端 availableActions 动作码（SupplyActions 中任务切片会用到的子集） */
export type TaskActionCode =
  | 'VIEW'
  | 'EDIT'
  | 'ASSIGN'
  | 'ACCEPT'
  | 'DECLINE'
  | 'REASSIGN'
  | 'CHANGE'
  | 'REVIEW'
  | 'CONFIRM'
  | 'REOPEN'
  | 'CLOSE'
  | 'CANCEL'
  | 'REMOVE'
  | 'EXECUTE'

/** 任务明细行（`PurchaseTaskItemVO`） */
export interface PurchaseTaskLine {
  id: Id
  taskId: Id
  requestLineId: Id
  itemId?: Id
  itemCodeSnapshot?: string
  itemNameSnapshot?: string
  specificationSnapshot?: string
  unitCode?: string
  stockUnitCode?: string
  conversionFactor?: string
  requestedQty?: string
  assignedQty?: string
  /** CONFIRMED+REVERSED 净额，服务端派生 */
  executedQty?: string
  lineStatus?: 'ACTIVE' | 'CANCELLED'
  cancelReason?: string
  remark?: string
}

/** 参与人（`PurchaseTaskVO.AssigneeVO`；schema 无逐人受理列，撤销以 revokedAt 表达） */
export interface PurchaseTaskAssignee {
  id: Id
  userId: Id
  userName?: string
  nickName?: string
  participantRole?: 'ROLE_OWNER' | 'ROLE_COLLABORATOR'
  assignedBy?: string
  assignedAt?: string
  revokedAt?: string
}

/** 变更申请（`PurchaseTaskVO.ChangeVO`） */
export interface PurchaseTaskChangeRecord {
  id: Id
  taskId: Id
  changeType: TaskChangeType
  beforeJson?: string
  afterJson?: string
  changeReason?: string
  reviewStatus: TaskChangeReviewStatus
  changedBy?: string
  changedAt?: string
  reviewedBy?: string
  reviewedAt?: string
  reviewOpinion?: string
}

/** 与后端 `PurchaseTaskVO` 字段一一对应 */
export interface SupplyPurchaseTask {
  id: Id
  companyId: Id
  taskNo: string
  taskTitle?: string
  requestId: Id
  requestNoSnapshot?: string
  applicantId?: Id
  applicantDeptId?: Id
  ownerUserId?: Id
  ownerName?: string
  status: TaskStatus
  acceptStatus?: TaskAcceptStatus
  confirmStatus?: TaskConfirmStatus
  demandType?: string
  budgetAmount?: string
  currencyCode?: string
  plannedStartDate?: string
  plannedFinishDate?: string
  deliveryLocationId?: Id
  deliveryAddressSnapshot?: string
  attachmentRefs?: string[]
  assignRemark?: string
  assignedBy?: string
  assignedAt?: string
  completedBy?: string
  completedAt?: string
  closedFlag?: string
  closedBy?: string
  closedAt?: string
  closeReason?: string
  remark?: string
  version?: number
  createdBy?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
  lines?: PurchaseTaskLine[]
  assignees?: PurchaseTaskAssignee[]
  changes?: PurchaseTaskChangeRecord[]
  availableActions?: TaskActionCode[]
}

/** 列表查询条件（`dto/PurchaseTaskQuery`） */
export interface TaskQueryParams {
  pageNum: number
  pageSize: number
  companyId?: Id
  keyword?: string
  requestId?: Id
  status?: TaskStatus
  acceptStatus?: TaskAcceptStatus
  confirmStatus?: TaskConfirmStatus
  demandType?: string
  ownerUserId?: Id
  onlyMine?: boolean
}

export interface TaskPage {
  rows: SupplyPurchaseTask[]
  total: number
}

/** 明细行入参（`dto/PurchaseTaskLineInput`：一行一请购明细锚点） */
export interface TaskLinePayload {
  requestLineId: Id
  assignedQty: string
  remark?: string
}

/** 建单/草稿修改请求（`dto/PurchaseTaskUpsertRequest` 建单段；request 快照服务端读取） */
export interface TaskUpsertPayload {
  companyId: Id
  taskTitle: string
  requestId: Id
  budgetAmount?: string
  currencyCode?: string
  plannedStartDate?: string
  plannedFinishDate?: string
  deliveryLocationId?: Id
  deliveryAddressSnapshot?: string
  attachmentRefs?: string[]
  lines: TaskLinePayload[]
  remark?: string
}

export interface TaskUpdatePayload extends TaskUpsertPayload {
  version: number
}

/** 分派/整体改派（ownerUserId 必填且唯一，协作者可空） */
export interface TaskDispatchPayload {
  companyId: Id
  version: number
  ownerUserId: Id
  collaboratorUserIds?: Id[]
  assignRemark?: string
}

/** 部分数量改派（动作端点即生效通道；不得低于已执行量，0 = 取消该行） */
export interface TaskReassignPayload {
  companyId: Id
  version: number
  requestLineId: Id
  newAssignedQty: string
  reason: string
}

/** 变更申请（QTY 需 requestLineId+newAssignedQty；DATE 需 newFinishDate；SUPPLIER 需 newSupplierId） */
export interface TaskChangePayload {
  companyId: Id
  changeType: TaskChangeType
  reason: string
  requestLineId?: Id
  newAssignedQty?: string
  newFinishDate?: string
  newSupplierId?: Id
  beforeJson?: string
  afterJson?: string
}

/** 任务状态枚举展示口径（与后端 PurchaseTask.STATUS_* 一致） */
export const TASK_STATUS_OPTIONS: Array<{ value: TaskStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'ASSIGNED', label: '已分派' },
  { value: 'IN_PROGRESS', label: '执行中' },
  { value: 'PARTIAL_COMPLETED', label: '部分完成' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'CLOSED', label: '已关闭' },
  { value: 'CANCELLED', label: '已取消' }
]
