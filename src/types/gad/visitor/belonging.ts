/**
 * GAD-05 访客管理 - 物品登记类型（对齐后端 `/gad/visitor/belonging` 合同）。
 *
 * 口径：
 * - ID/数量一律 string（数量为字符串小数，禁止 Number() 运算）；
 * - entryStatus 状态机由后端强校验，前端仅按状态 + 权限码显隐动作按钮；
 * - 批准/校验动作均需携带乐观锁 version。
 */

export type Id = string

/** 物品登记状态 */
export type BelongingEntryStatus = 'REGISTERED' | 'APPROVED' | 'REJECTED' | 'EXITED'

/** 物品类型 */
export type BelongingType = 'EQUIPMENT' | 'TOOL' | 'GOODS' | 'PERSONAL' | 'OTHER'

/** 批准结论 */
export type BelongingApprovalResult = 'APPROVED' | 'REJECTED'

/** 进出方向 */
export type BelongingEventType = 'ENTRY' | 'EXIT'

/** 进出校验结果 */
export type BelongingCheckResult = 'MATCHED' | 'DIFFERENT' | 'EXCEPTION'

/** 物品进出事件（详情 events） */
export interface BelongingEventVO {
  id: Id
  belongingId?: Id
  eventType: BelongingEventType
  eventAt?: string
  quantity?: string
  checkedBy?: string
  checkResult?: BelongingCheckResult
  differenceNote?: string
}

/** 与后端 `BelongingVO` 字段一一对应 */
export interface BelongingVO {
  id: Id
  companyId: Id
  checkinId: Id
  belongingNo: string
  belongingType: BelongingType
  belongingName: string
  specification?: string
  serialNo?: string
  quantity?: string
  unitCode?: string
  entryStatus: BelongingEntryStatus
  approvalResult?: BelongingApprovalResult | string
  approvedBy?: string
  approvedAt?: string
  exitChecked?: boolean
  exitCheckedBy?: string
  exitCheckedAt?: string
  remark?: string
  createdBy?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
  version?: number
  events?: BelongingEventVO[]
}

/** 登记物品请求体（POST `/gad/visitor/belonging`） */
export interface BelongingCreatePayload {
  companyId: Id
  checkinId: Id
  belongingType: BelongingType
  belongingName: string
  specification?: string
  serialNo?: string
  /** 字符串小数 */
  quantity: string
  unitCode?: string
  remark?: string
}

/** 批准/驳回（POST `/{id}/approve`，query 参数） */
export interface BelongingApproveParams {
  companyId: Id
  version: number
  result: BelongingApprovalResult
  remark?: string
}

/** 进出校验（POST `/{id}/check`，body） */
export interface BelongingCheckPayload {
  companyId: Id
  version: number
  eventType: BelongingEventType
  /** 字符串小数 */
  quantity: string
  checkResult: BelongingCheckResult
  differenceNote?: string
}

export interface BelongingQueryParams {
  companyId: Id
  checkinId?: Id
  keyword?: string
  entryStatus?: string
  belongingType?: string
  pageNum: number
  pageSize: number
}

export interface BelongingPage {
  rows: BelongingVO[]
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

export const BELONGING_ENTRY_STATUS_LABELS: Record<BelongingEntryStatus, string> = {
  REGISTERED: '已登记',
  APPROVED: '已批准',
  REJECTED: '已驳回',
  EXITED: '已带出'
}

export const BELONGING_TYPE_LABELS: Record<BelongingType, string> = {
  EQUIPMENT: '设备',
  TOOL: '工具',
  GOODS: '物料',
  PERSONAL: '个人物品',
  OTHER: '其他'
}

export const BELONGING_APPROVAL_RESULT_LABELS: Record<BelongingApprovalResult, string> = {
  APPROVED: '批准',
  REJECTED: '驳回'
}

export const BELONGING_EVENT_TYPE_LABELS: Record<BelongingEventType, string> = {
  ENTRY: '带入',
  EXIT: '带出'
}

export const BELONGING_CHECK_RESULT_LABELS: Record<BelongingCheckResult, string> = {
  MATCHED: '一致',
  DIFFERENT: '不符',
  EXCEPTION: '异常'
}

/** 入访登记状态（下拉 label 展示用） */
export const CHECKIN_STATUS_LABELS: Record<string, string> = {
  CHECKED_IN: '已登记待入厂',
  IN_SITE: '在厂',
  CHECKED_OUT: '已离厂',
  REJECTED: '已拒绝',
  ABNORMAL: '异常'
}
