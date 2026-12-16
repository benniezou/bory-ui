/**
 * GAD-05 入访登记类型（对齐后端 `/gad/visitor/checkin` 合同）。
 *
 * 口径：
 * - ID / 数量一律 string；时间字段为 `yyyy-MM-dd HH:mm:ss` 字符串；
 * - 状态：CHECKED_IN 已登记待入厂 / IN_SITE 在厂 / CHECKED_OUT 已离厂 / REJECTED 已拒绝 / ABNORMAL 异常；
 * - 状态动作（enter / reject / abnormal）走独立 POST 端点，version 必传；
 * - 随行人员 companions 为嵌套数组，新建随单提交，编辑仅改主单字段。
 */

export type Id = string

export type VisitorCheckinStatus = 'CHECKED_IN' | 'IN_SITE' | 'CHECKED_OUT' | 'REJECTED' | 'ABNORMAL'

export type VisitorCheckinMethod = 'MANUAL' | 'QR' | 'CARD' | 'DEVICE' | 'OTHER'

/** 入访详情内的随行人员 */
export interface VisitorCheckinCompanion {
  id: Id
  checkinId?: Id
  visitorId?: Id
  companionName?: string
  mobile?: string
  identityType?: string
  checkinStatus?: string
  checkinAt?: string
  checkoutAt?: string
}

/** 与后端 VisitorCheckinVO 字段一一对应 */
export interface VisitorCheckinVO {
  id: Id
  companyId?: Id
  checkinNo?: string
  appointmentId?: Id
  appointmentGuestId?: Id
  visitorId?: Id
  visitorName?: string
  visitorMobile?: string
  organizationName?: string
  identityType?: string
  hostEmployeeId?: Id
  hostDeptId?: Id
  visitLocationId?: Id
  entryGateLocationId?: Id
  checkinAt?: string
  checkinMethod?: VisitorCheckinMethod | string
  identityVerified?: boolean
  verifiedBy?: Id | string
  verifiedAt?: string
  visitReason?: string
  actualGuestCount?: number
  expectedLeaveAt?: string
  status: VisitorCheckinStatus
  receptionistId?: Id | string
  remark?: string
  createdBy?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
  version?: number
  companions?: VisitorCheckinCompanion[]
}

export interface VisitorCheckinQueryParams {
  companyId: Id
  keyword?: string
  status?: string
  hostEmployeeId?: Id
  dateFrom?: string
  dateTo?: string
  pageNum: number
  pageSize: number
}

/** 随行人员录入项（visitorId 可空） */
export interface VisitorCheckinCompanionInput {
  visitorId?: Id
  companionName: string
  mobile?: string
  identityType?: string
}

/** 新建入访登记请求（POST，带 Idempotency-Key） */
export interface VisitorCheckinCreatePayload {
  companyId: Id
  appointmentId: Id
  appointmentGuestId?: Id
  visitorId: Id
  hostEmployeeId: Id
  hostDeptId?: Id
  visitLocationId?: Id
  entryGateLocationId?: Id
  checkinMethod: VisitorCheckinMethod
  identityVerified: boolean
  visitReason?: string
  expectedLeaveAt?: string
  remark?: string
  companions: VisitorCheckinCompanionInput[]
}

/** 编辑入访登记请求（PUT，仅 CHECKED_IN / IN_SITE 可编辑，version 必传） */
export interface VisitorCheckinUpdatePayload {
  companyId: Id
  version: number
  hostEmployeeId: Id
  hostDeptId?: Id
  visitLocationId?: Id
  entryGateLocationId?: Id
  visitReason?: string
  expectedLeaveAt?: string
  remark?: string
}

// ---------------------------------------------------------------- 展示口径

export const CHECKIN_STATUS_LABELS: Record<VisitorCheckinStatus, string> = {
  CHECKED_IN: '已登记待入厂',
  IN_SITE: '在厂',
  CHECKED_OUT: '已离厂',
  REJECTED: '已拒绝',
  ABNORMAL: '异常'
}

export const CHECKIN_METHOD_LABELS: Record<VisitorCheckinMethod, string> = {
  MANUAL: '人工',
  QR: '二维码',
  CARD: '证件',
  DEVICE: '设备',
  OTHER: '其他'
}

export const CHECKIN_IDENTITY_TYPE_LABELS: Record<string, string> = {
  ID_CARD: '身份证',
  PASSPORT: '护照',
  HK_MACAO_PASS: '港澳通行证',
  TAIWAN_PASS: '台湾通行证',
  OTHER: '其他'
}

/** 状态标签色 */
export function checkinStatusTagType(
  status?: string | null
): 'success' | 'warning' | 'info' | 'danger' {
  if (status === 'IN_SITE') return 'success'
  if (status === 'CHECKED_IN') return 'warning'
  if (status === 'REJECTED' || status === 'ABNORMAL') return 'danger'
  return 'info'
}

/** 入访状态文案（未知值原样透出） */
export function checkinStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return CHECKIN_STATUS_LABELS[value as VisitorCheckinStatus] ?? value
}

/** 入访方式文案（未知值原样透出） */
export function checkinMethodLabel(value?: string | null): string {
  if (!value) return '—'
  return CHECKIN_METHOD_LABELS[value as VisitorCheckinMethod] ?? value
}

/** 证件类型文案（未知值原样透出） */
export function checkinIdentityTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return CHECKIN_IDENTITY_TYPE_LABELS[value] ?? value
}
