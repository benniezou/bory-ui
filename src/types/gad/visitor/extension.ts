/**
 * GAD-05 访客管理 - 访问延期类型（对齐后端 `/gad/visitor/extension` 合同）。
 *
 * 口径：延期申请挂在入访登记（checkinId）上；审批动作带乐观锁 version，
 * 拒绝（REJECTED）时审批意见必填。
 */

export type Id = string

/** 延期申请状态 */
export type ExtensionStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'

/** 审批结论 */
export type ExtensionDecision = 'APPROVED' | 'REJECTED'

/** 与后端 `ExtensionVO` 字段一一对应 */
export interface ExtensionVO {
  id: Id
  companyId: Id
  checkinId: Id
  originalLeaveAt?: string
  requestedLeaveAt?: string
  extensionReason?: string
  requestedBy?: string
  confirmedBy?: string
  confirmedAt?: string
  confirmResult?: ExtensionDecision | string
  status: ExtensionStatus
  createdAt?: string
  updatedAt?: string
  version?: number
}

/** 申请延期请求体（POST `/gad/visitor/extension`） */
export interface ExtensionCreatePayload {
  companyId: Id
  checkinId: Id
  requestedLeaveAt: string
  extensionReason: string
}

/** 审批（POST `/{id}/approve`，query 参数） */
export interface ExtensionApproveParams {
  companyId: Id
  version: number
  decision: ExtensionDecision
  comment?: string
}

export interface ExtensionQueryParams {
  companyId: Id
  checkinId?: Id
  status?: string
  pageNum: number
  pageSize: number
}

export interface ExtensionPage {
  rows: ExtensionVO[]
  total: number
}

/** 入访登记下拉选项（`GET /gad/visitor/checkin/list` 的最小字段集） */
export interface VisitorCheckinOption {
  id: Id
  checkinNo?: string
  visitorName?: string
  status?: string
}

// ---------------------------------------------------------------- 展示口径

export const EXTENSION_STATUS_LABELS: Record<ExtensionStatus, string> = {
  PENDING: '待审批',
  APPROVED: '已同意',
  REJECTED: '已拒绝',
  CANCELLED: '已取消'
}

export const EXTENSION_CONFIRM_RESULT_LABELS: Record<ExtensionDecision, string> = {
  APPROVED: '同意',
  REJECTED: '拒绝'
}

/** 入访登记状态（下拉 label 展示用） */
export const CHECKIN_STATUS_LABELS: Record<string, string> = {
  CHECKED_IN: '已登记待入厂',
  IN_SITE: '在厂',
  CHECKED_OUT: '已离厂',
  REJECTED: '已拒绝',
  ABNORMAL: '异常'
}
