/**
 * GAD-05.2 来访预约域类型（对齐后端 `vo/VisitorAppointmentVO`、`vo/VisitorAppointmentGuestVO`、
 * `vo/VisitorAppointmentRequirementVO`、`vo/VisitorAppointmentReviewVO`、
 * `dto/VisitorAppointmentUpsertRequest`、`dto/VisitorAppointmentQuery`）。
 *
 * 口径：
 * - 预约 / 申请 / 审核共用同一张来访单表与同一份 VO，申请与审核类型文件复用本文件；
 * - ID 一律 string，version 为 number；visitorCount / guestSequence 为 number；
 * - 单号、状态、sourceType（预约固定 APPOINTMENT）由服务端生成，前端不传；
 * - 时间统一 "yyyy-MM-dd HH:mm:ss" 字符串，展示用 formatDateTime。
 */

export type Id = string

export type VisitorAppointmentType =
  | 'NORMAL'
  | 'MEETING'
  | 'INTERVIEW'
  | 'DELIVERY'
  | 'SERVICE'
  | 'OTHER'

export type VisitorAppointmentStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'ARRIVED'
  | 'COMPLETED'
  | 'NO_SHOW'

export type VisitorSourceType = 'APPOINTMENT' | 'APPLICATION' | 'WALK_IN'

export type VisitorConfirmResult = 'APPROVED' | 'REJECTED' | 'RETURNED'

export type VisitorRequirementType =
  | 'RECEPTION'
  | 'MEETING'
  | 'MEAL'
  | 'PARKING'
  | 'ACCESS'
  | 'OTHER'

/** 访客人员明细（团体来访） */
export interface VisitorAppointmentGuestVO {
  id?: Id
  appointmentId?: Id
  visitorId?: Id
  guestSequence?: number
  guestName?: string
  mobile?: string
  organizationName?: string
  identityType?: string
  isPrimaryContact?: boolean
  checkStatus?: string
  remark?: string
}

/** 接待要求明细 */
export interface VisitorAppointmentRequirementVO {
  id?: Id
  appointmentId?: Id
  requirementType?: string
  requirementDesc?: string
  requiredAt?: string
  locationId?: Id
  status?: string
  assignedTo?: string
  resultNote?: string
}

/** 审核留痕 */
export interface VisitorAppointmentReviewVO {
  id?: Id
  appointmentId?: Id
  reviewResult?: VisitorConfirmResult | string
  reviewerId?: string
  reviewComment?: string
  reviewedAt?: string
}

/** 来访单 VO（预约 / 申请 / 审核共用） */
export interface VisitorAppointmentVO {
  id: Id
  companyId: Id
  appointmentNo: string
  sourceType?: VisitorSourceType | string
  appointmentType?: VisitorAppointmentType | string
  visitSubject?: string
  visitPurpose?: string
  visitorId?: Id
  visitorName?: string
  visitorMobile?: string
  visitorOrgName?: string
  visitorCount?: number
  hostEmployeeId?: Id
  hostDeptId?: Id
  receptionDeptId?: Id
  expectedArrivalAt?: string
  expectedLeaveAt?: string
  visitLocationId?: Id
  entryGateLocationId?: Id
  meetingId?: Id
  status: VisitorAppointmentStatus | string
  submittedAt?: string
  confirmedBy?: string
  confirmedAt?: string
  confirmResult?: VisitorConfirmResult | string
  confirmComment?: string
  cancelReason?: string
  remark?: string
  createdBy?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
  version?: number
  guests?: VisitorAppointmentGuestVO[]
  requirements?: VisitorAppointmentRequirementVO[]
  reviews?: VisitorAppointmentReviewVO[]
}

export interface VisitorAppointmentPage {
  rows: VisitorAppointmentVO[]
  total: number
}

// ---------------------------------------------------------------- 查询参数

export interface VisitorAppointmentQueryParams {
  companyId: Id
  keyword?: string
  status?: string
  appointmentType?: string
  hostEmployeeId?: Id
  /** yyyy-MM-dd */
  dateFrom?: string
  /** yyyy-MM-dd */
  dateTo?: string
  pageNum: number
  pageSize: number
}

// ---------------------------------------------------------------- 写入入参

export interface VisitorGuestInput {
  guestSequence?: number
  guestName: string
  mobile?: string
  organizationName?: string
  isPrimaryContact: boolean
}

export interface VisitorRequirementInput {
  requirementType: string
  requirementDesc: string
  /** yyyy-MM-dd HH:mm:ss */
  requiredAt?: string
  locationId?: Id
}

export interface VisitorAppointmentUpsertPayload {
  companyId: Id
  /** 仅申请页使用：APPLICATION / WALK_IN（预约页不传） */
  sourceType?: VisitorSourceType
  /** 修改 / 变更时必填（乐观锁） */
  version?: number
  appointmentType: VisitorAppointmentType
  visitSubject: string
  visitPurpose?: string
  visitorName: string
  visitorMobile?: string
  visitorOrgName?: string
  visitorCount: number
  hostEmployeeId: Id
  hostDeptId?: Id
  receptionDeptId?: Id
  /** yyyy-MM-dd HH:mm:ss */
  expectedArrivalAt: string
  /** yyyy-MM-dd HH:mm:ss */
  expectedLeaveAt?: string
  visitLocationId?: Id
  entryGateLocationId?: Id
  meetingId?: Id
  remark?: string
  guests: VisitorGuestInput[]
  requirements: VisitorRequirementInput[]
}

export interface VisitorAppointmentUpdatePayload extends VisitorAppointmentUpsertPayload {
  version: number
}

// ---------------------------------------------------------------- 展示口径

export const VISITOR_APPOINTMENT_STATUS_LABELS: Record<VisitorAppointmentStatus, string> = {
  DRAFT: '草稿',
  SUBMITTED: '待审核',
  CONFIRMED: '已确认',
  REJECTED: '已驳回',
  CANCELLED: '已取消',
  ARRIVED: '已到访',
  COMPLETED: '已完成',
  NO_SHOW: '未到访'
}

export const VISITOR_APPOINTMENT_TYPE_LABELS: Record<VisitorAppointmentType, string> = {
  NORMAL: '普通来访',
  MEETING: '会议',
  INTERVIEW: '面试',
  DELIVERY: '送货',
  SERVICE: '服务',
  OTHER: '其他'
}

export const VISITOR_SOURCE_TYPE_LABELS: Record<VisitorSourceType, string> = {
  APPOINTMENT: '来访预约',
  APPLICATION: '来访申请',
  WALK_IN: '临时来访'
}

export const VISITOR_CONFIRM_RESULT_LABELS: Record<VisitorConfirmResult, string> = {
  APPROVED: '通过',
  REJECTED: '驳回',
  RETURNED: '退回修改'
}

export const VISITOR_REQUIREMENT_TYPE_LABELS: Record<VisitorRequirementType, string> = {
  RECEPTION: '接待',
  MEETING: '会议',
  MEAL: '用餐',
  PARKING: '停车',
  ACCESS: '通行',
  OTHER: '其他'
}

export const VISITOR_REQUIREMENT_TYPE_OPTIONS: Array<{ value: VisitorRequirementType; label: string }> = [
  { value: 'RECEPTION', label: '接待' },
  { value: 'MEETING', label: '会议' },
  { value: 'MEAL', label: '用餐' },
  { value: 'PARKING', label: '停车' },
  { value: 'ACCESS', label: '通行' },
  { value: 'OTHER', label: '其他' }
]

/** 状态标签色（与 GAD-02 一致的 info/success/warning/danger 四色口径） */
export function visitorAppointmentStatusTagType(
  status?: string
): 'success' | 'warning' | 'info' | 'danger' {
  if (status === 'CONFIRMED' || status === 'ARRIVED' || status === 'COMPLETED') return 'success'
  if (status === 'SUBMITTED') return 'warning'
  if (status === 'REJECTED' || status === 'NO_SHOW') return 'danger'
  return 'info'
}

export function visitorConfirmResultTagType(
  result?: string
): 'success' | 'warning' | 'info' | 'danger' {
  if (result === 'APPROVED') return 'success'
  if (result === 'REJECTED') return 'danger'
  if (result === 'RETURNED') return 'warning'
  return 'info'
}
