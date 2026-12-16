/**
 * GAD-05 访客管理 - 离访登记与超时未离厂类型（对齐后端 `/gad/visitor/checkout` 合同）。
 *
 * 口径：
 * - ID/时间一律 string；checkoutResult 由后端按核验明细裁决，前端只读展示；
 * - 核验明细 checks 逐行提交（checkItemType/sourceRecordId/checkResult/checkDescription）。
 */

export type Id = string

/** 离厂方式 */
export type CheckoutMethod = 'MANUAL' | 'DEVICE'

/** 离访结果 */
export type CheckoutResult = 'NORMAL' | 'EXCEPTION' | 'REQUIRES_REVIEW'

/** 核验项目类型 */
export type CheckItemType = 'PASS' | 'BELONGING' | 'VEHICLE' | 'OTHER'

/** 核验结果 */
export type CheckItemResult = 'MATCHED' | 'MISSING' | 'DIFFERENT' | 'EXEMPTED'

/** 离访核验明细（详情 checks） */
export interface CheckoutCheckVO {
  id: Id
  checkoutId?: Id
  checkItemType: CheckItemType
  sourceRecordId?: Id
  checkResult: CheckItemResult
  checkDescription?: string
  checkedBy?: string
  checkedAt?: string
}

/** 与后端 `CheckoutVO` 字段一一对应 */
export interface CheckoutVO {
  id: Id
  companyId: Id
  checkoutNo: string
  checkinId: Id
  checkinNo?: string
  visitorId?: Id
  visitorName?: string
  organizationName?: string
  checkoutAt?: string
  checkoutGateLocationId?: Id
  checkoutMethod?: CheckoutMethod | string
  passReturned?: boolean
  belongingsChecked?: boolean
  vehicleChecked?: boolean
  hostConfirmed?: boolean
  checkoutOperatorId?: string
  checkoutResult?: CheckoutResult | string
  exceptionNote?: string
  remark?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
  version?: number
  checks?: CheckoutCheckVO[]
}

/** 核验明细录入行 */
export interface CheckoutCheckPayload {
  checkItemType: CheckItemType
  sourceRecordId?: Id
  checkResult: CheckItemResult
  checkDescription?: string
}

/** 登记离厂请求体（POST `/gad/visitor/checkout`） */
export interface CheckoutCreatePayload {
  companyId: Id
  checkinId: Id
  /** 可空：缺省取当前时间 */
  checkoutAt?: string
  checkoutGateLocationId?: Id
  checkoutMethod: CheckoutMethod
  passReturned: boolean
  belongingsChecked: boolean
  vehicleChecked: boolean
  hostConfirmed: boolean
  exceptionNote?: string
  remark?: string
  checks: CheckoutCheckPayload[]
}

/** 超时未离厂（GET `/gad/visitor/checkout/pending-overdue` 纯数组行） */
export interface PendingOverdueVO {
  checkinId: Id
  checkinNo?: string
  visitorId?: Id
  visitorName?: string
  organizationName?: string
  hostEmployeeId?: Id
  checkinAt?: string
  expectedLeaveAt?: string
  /** 超时小时数（后端派生，展示直接用） */
  overdueHours?: string | number
}

/** 超时离厂核实（POST `/gad/visitor/checkout/overdue-verify`） */
export interface OverdueVerifyPayload {
  companyId: Id
  checkinId: Id
  verifiedLeaveAt: string
  checkoutGateLocationId?: Id
  remark: string
}

export interface CheckoutQueryParams {
  companyId: Id
  keyword?: string
  checkoutResult?: string
  dateFrom?: string
  dateTo?: string
  pageNum: number
  pageSize: number
}

export interface CheckoutPage {
  rows: CheckoutVO[]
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

export const CHECKOUT_RESULT_LABELS: Record<CheckoutResult, string> = {
  NORMAL: '正常',
  EXCEPTION: '异常',
  REQUIRES_REVIEW: '待复核'
}

export const CHECKOUT_METHOD_LABELS: Record<CheckoutMethod, string> = {
  MANUAL: '人工',
  DEVICE: '设备'
}

export const CHECK_ITEM_TYPE_LABELS: Record<CheckItemType, string> = {
  PASS: '通行证',
  BELONGING: '物品',
  VEHICLE: '车辆',
  OTHER: '其他'
}

export const CHECK_ITEM_RESULT_LABELS: Record<CheckItemResult, string> = {
  MATCHED: '一致',
  MISSING: '缺失',
  DIFFERENT: '不符',
  EXEMPTED: '免检'
}

/** 入访登记状态（下拉 label 展示用） */
export const CHECKIN_STATUS_LABELS: Record<string, string> = {
  CHECKED_IN: '已登记待入厂',
  IN_SITE: '在厂',
  CHECKED_OUT: '已离厂',
  REJECTED: '已拒绝',
  ABNORMAL: '异常'
}
