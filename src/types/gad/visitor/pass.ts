/**
 * GAD-05 通行证与门禁事件类型（对齐 `/gad/visitor/pass` 与 `/gad/visitor/access-event` 合同）。
 *
 * 口径：
 * - 通行证状态：ACTIVE 有效 / RETURNED 已归还 / EXPIRED 已过期 / LOST 已挂失 / REVOKED 已撤销；
 * - 门禁事件结果：ALLOWED 放行 / DENIED 拒绝 / ERROR 异常；方向：IN 进 / OUT 出；
 * - 动作端点（return / revoke / extend / lost）均为 query 参数 + version 必传；
 * - 凭证 payload/signature 为服务端签发结果，页面只读展示。
 */

export type Id = string

export type VisitorPassStatus = 'ACTIVE' | 'RETURNED' | 'EXPIRED' | 'LOST' | 'REVOKED'

export type VisitorPassType = 'TEMPORARY' | 'VIP' | 'VEHICLE' | 'CONTRACTOR' | 'OTHER'

export type VisitorPassAccessType = 'ALLOW' | 'DENY'

export type VisitorPassChangeType = 'ISSUE' | 'EXTEND' | 'RESTRICT' | 'REVOKE' | 'RETURN' | 'LOST'

export type VisitorAccessDirection = 'IN' | 'OUT'

export type VisitorAccessResult = 'ALLOWED' | 'DENIED' | 'ERROR'

/** 通行地点授权明细 */
export interface VisitorPassLocation {
  id?: Id
  passId?: Id
  locationId: Id
  accessType?: VisitorPassAccessType | string
  validFrom?: string
  validTo?: string
  remark?: string
}

/** 通行证变更历史（快照为 JSON 文本，页面可折叠展示） */
export interface VisitorPassHistory {
  id: Id
  passId?: Id
  changeType?: VisitorPassChangeType | string
  beforeSnapshot?: string
  afterSnapshot?: string
  changeReason?: string
  operatorId?: Id | string
  operatedAt?: string
}

/** 与后端 VisitorPassVO 字段一一对应 */
export interface VisitorPassVO {
  id: Id
  companyId?: Id
  passNo?: string
  passType?: VisitorPassType | string
  checkinId?: Id
  visitorId?: Id
  passCardNo?: string
  issueAt?: string
  validFrom?: string
  validTo?: string
  accessScope?: string
  accessTimeRule?: string
  passStatus: VisitorPassStatus
  issuedBy?: Id | string
  returnedAt?: string
  returnedBy?: Id | string
  revokedAt?: string
  revokedBy?: Id | string
  revokeReason?: string
  remark?: string
  createdBy?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
  version?: number
  locations?: VisitorPassLocation[]
  history?: VisitorPassHistory[]
}

export interface VisitorPassQueryParams {
  companyId: Id
  keyword?: string
  passStatus?: string
  passType?: string
  checkinId?: Id
  visitorId?: Id
  pageNum: number
  pageSize: number
}

/** 发放通行证时的通行地点行 */
export interface VisitorPassLocationInput {
  locationId: Id
  accessType: VisitorPassAccessType
  validFrom?: string
  validTo?: string
}

/** 发放通行证请求（POST，带 Idempotency-Key） */
export interface VisitorPassIssuePayload {
  companyId: Id
  checkinId: Id
  passType: VisitorPassType
  passCardNo: string
  validFrom: string
  validTo: string
  accessScope?: string
  accessTimeRule?: string
  locations: VisitorPassLocationInput[]
  remark?: string
}

/** GET /{id}/credential 返回的通行凭证 */
export interface VisitorPassCredentialVO {
  passNo?: string
  checkinId?: Id
  validFrom?: string
  validTo?: string
  locationIds?: string[]
  payload?: string
  signature?: string
}

/** 与后端 VisitorAccessEventVO 字段一一对应 */
export interface VisitorAccessEventVO {
  id: Id
  companyId?: Id
  eventNo?: string
  checkinId?: Id
  passId?: Id
  visitorId?: Id
  passCardNo?: string
  locationId?: Id
  gateName?: string
  direction?: VisitorAccessDirection | string
  eventAt?: string
  eventSource?: string
  accessResult?: VisitorAccessResult | string
  denyReason?: string
  deviceEventId?: string
  operatorId?: Id | string
  rawEventSnapshot?: string
  createdAt?: string
}

export interface VisitorAccessEventQueryParams {
  companyId: Id
  checkinId?: Id
  passId?: Id
  locationId?: Id
  direction?: string
  accessResult?: string
  dateFrom?: string
  dateTo?: string
  pageNum: number
  pageSize: number
}

/** 上报通行事件请求（POST /gad/visitor/access-event，带 Idempotency-Key） */
export interface VisitorAccessEventReportPayload {
  companyId: Id
  passId?: Id
  passCardNo?: string
  checkinId?: Id
  locationId: Id
  gateName?: string
  direction: VisitorAccessDirection
  eventAt?: string
  eventSource: string
  deviceEventId?: string
  rawEventSnapshot?: string
}

// ---------------------------------------------------------------- 展示口径

export const PASS_STATUS_LABELS: Record<VisitorPassStatus, string> = {
  ACTIVE: '有效',
  RETURNED: '已归还',
  EXPIRED: '已过期',
  LOST: '已挂失',
  REVOKED: '已撤销'
}

export const PASS_TYPE_LABELS: Record<VisitorPassType, string> = {
  TEMPORARY: '临时',
  VIP: '贵宾',
  VEHICLE: '车辆',
  CONTRACTOR: '施工',
  OTHER: '其他'
}

export const PASS_ACCESS_TYPE_LABELS: Record<VisitorPassAccessType, string> = {
  ALLOW: '允许',
  DENY: '禁止'
}

export const PASS_CHANGE_TYPE_LABELS: Record<VisitorPassChangeType, string> = {
  ISSUE: '发放',
  EXTEND: '延期',
  RESTRICT: '限制',
  REVOKE: '撤销',
  RETURN: '归还',
  LOST: '挂失'
}

export const ACCESS_DIRECTION_LABELS: Record<VisitorAccessDirection, string> = {
  IN: '进',
  OUT: '出'
}

export const ACCESS_RESULT_LABELS: Record<VisitorAccessResult, string> = {
  ALLOWED: '放行',
  DENIED: '拒绝',
  ERROR: '异常'
}

export const ACCESS_EVENT_SOURCE_LABELS: Record<string, string> = {
  MANUAL: '人工上报',
  GATE_SYSTEM: '门禁系统',
  DEVICE: '设备'
}

export const ACCESS_EVENT_SOURCE_OPTIONS: string[] = ['MANUAL', 'GATE_SYSTEM', 'DEVICE']

/** 通行证状态标签色 */
export function passStatusTagType(
  status?: string | null
): 'success' | 'warning' | 'info' | 'danger' {
  if (status === 'ACTIVE') return 'success'
  if (status === 'LOST') return 'warning'
  if (status === 'REVOKED') return 'danger'
  return 'info'
}

/** 通行证状态文案（未知值原样透出） */
export function passStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return PASS_STATUS_LABELS[value as VisitorPassStatus] ?? value
}

/** 通行证类型文案（未知值原样透出） */
export function passTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return PASS_TYPE_LABELS[value as VisitorPassType] ?? value
}

/** 通行地点授权类型文案（未知值原样透出） */
export function passAccessTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return PASS_ACCESS_TYPE_LABELS[value as VisitorPassAccessType] ?? value
}

/** 通行证变更类型文案（未知值原样透出） */
export function passChangeTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return PASS_CHANGE_TYPE_LABELS[value as VisitorPassChangeType] ?? value
}

/** 门禁方向文案（未知值原样透出） */
export function accessDirectionLabel(value?: string | null): string {
  if (!value) return '—'
  return ACCESS_DIRECTION_LABELS[value as VisitorAccessDirection] ?? value
}

/** 门禁结果文案（未知值原样透出） */
export function accessResultLabel(value?: string | null): string {
  if (!value) return '—'
  return ACCESS_RESULT_LABELS[value as VisitorAccessResult] ?? value
}

/** 门禁事件来源文案（未知值原样透出） */
export function accessEventSourceLabel(value?: string | null): string {
  if (!value) return '—'
  return ACCESS_EVENT_SOURCE_LABELS[value] ?? value
}

/** 门禁结果标签色 */
export function accessResultTagType(
  result?: string | null
): 'success' | 'warning' | 'info' | 'danger' {
  if (result === 'ALLOWED') return 'success'
  if (result === 'DENIED') return 'danger'
  if (result === 'ERROR') return 'warning'
  return 'info'
}
