/**
 * GAD-05 接待安排类型（对齐后端 `/gad/visitor/reception` 合同）。
 *
 * 口径：
 * - 状态：PLANNED 已计划 / READY 已就绪 / IN_PROGRESS 接待中 / COMPLETED 已完成 / CANCELLED 已取消；
 * - 接待类型为可配置文本（默认 NORMAL，常用 NORMAL/VIP/GROUP/OTHER）；
 * - 接待人员 staff 嵌套提交，完成接待必填 result，取消必填 reason。
 */

export type Id = string

export type VisitorReceptionStatus = 'PLANNED' | 'READY' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'

/** 接待人员明细 */
export interface VisitorReceptionStaffVO {
  id: Id
  receptionId?: Id
  employeeId?: Id
  staffRole?: string
  startAt?: string
  endAt?: string
  remark?: string
}

/** 与后端 ReceptionVO 字段一一对应 */
export interface VisitorReceptionVO {
  id: Id
  companyId?: Id
  receptionNo?: string
  appointmentId?: Id
  receptionType?: string
  receptionDeptId?: Id
  receptionEmployeeId?: Id
  backupEmployeeId?: Id
  plannedStartAt?: string
  plannedEndAt?: string
  receptionLocationId?: Id
  receptionPlan?: string
  status: VisitorReceptionStatus
  actualStartAt?: string
  actualEndAt?: string
  receptionResult?: string
  remark?: string
  createdBy?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
  version?: number
  staff?: VisitorReceptionStaffVO[]
}

export interface VisitorReceptionQueryParams {
  companyId: Id
  keyword?: string
  status?: string
  receptionType?: string
  receptionEmployeeId?: Id
  dateFrom?: string
  dateTo?: string
  pageNum: number
  pageSize: number
}

/** 接待人员录入项 */
export interface VisitorReceptionStaffInput {
  employeeId: Id
  staffRole?: string
  startAt?: string
  endAt?: string
  remark?: string
}

/** 新建接待请求（POST，带 Idempotency-Key） */
export interface VisitorReceptionUpsertPayload {
  companyId: Id
  appointmentId: Id
  receptionType: string
  receptionDeptId?: Id
  receptionEmployeeId: Id
  backupEmployeeId?: Id
  plannedStartAt: string
  plannedEndAt?: string
  receptionLocationId?: Id
  receptionPlan?: string
  remark?: string
  staff: VisitorReceptionStaffInput[]
}

/** 编辑接待请求（PUT，version 必传） */
export interface VisitorReceptionUpdatePayload extends VisitorReceptionUpsertPayload {
  version: number
}

/** 预约下拉选项（GET /gad/visitor/appointment/list 的精简视图） */
export interface VisitorAppointmentOption {
  id: Id
  appointmentNo?: string
  visitSubject?: string
  visitorName?: string
}

// ---------------------------------------------------------------- 展示口径

export const RECEPTION_STATUS_LABELS: Record<VisitorReceptionStatus, string> = {
  PLANNED: '已计划',
  READY: '已就绪',
  IN_PROGRESS: '接待中',
  COMPLETED: '已完成',
  CANCELLED: '已取消'
}

export const RECEPTION_TYPE_LABELS: Record<string, string> = {
  NORMAL: '常规接待',
  VIP: '贵宾接待',
  GROUP: '团体接待',
  OTHER: '其他'
}

export const RECEPTION_TYPE_OPTIONS: string[] = ['NORMAL', 'VIP', 'GROUP', 'OTHER']

export const RECEPTION_STAFF_ROLE_OPTIONS: string[] = ['ASSISTANT', 'HOST', 'INTERPRETER', 'SECURITY', 'OTHER']

/** 接待状态标签色 */
export function receptionStatusTagType(
  status?: string | null
): 'success' | 'warning' | 'info' | 'danger' {
  if (status === 'IN_PROGRESS') return 'success'
  if (status === 'READY') return 'warning'
  if (status === 'CANCELLED') return 'danger'
  return 'info'
}

/** 接待状态文案（未知值原样透出） */
export function receptionStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return RECEPTION_STATUS_LABELS[value as VisitorReceptionStatus] ?? value
}

/** 接待类型文案（未知值原样透出） */
export function receptionTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return RECEPTION_TYPE_LABELS[value] ?? value
}
