/**
 * GAD-05 访客核验类型（对齐后端 `/gad/visitor/verification` 合同）。
 *
 * 口径：
 * - ID / 数量一律 string（雪花 ID 超出 JS 安全整数范围）；
 * - 候选列表 = 已确认来访单（含 guests 概要），核验匹配/建档结果字段名与后端 VO 严格一致；
 * - 状态文案常量集中在本文件，页面不散落硬编码中文。
 */

export type Id = string

/** 来访单来源：预约 / 申请 / 现场来访 */
export type VisitorVerificationSourceType = 'APPOINTMENT' | 'APPLICATION' | 'WALK_IN'

/** 证件类型（核验 / 建档共用） */
export type VisitorDocType = 'ID_CARD' | 'PASSPORT' | 'HK_MACAO_PASS' | 'TAIWAN_PASS' | 'OTHER'

/** 访客分类 */
export type VisitorCategory = 'CUSTOMER' | 'SUPPLIER' | 'PARTNER' | 'GOVERNMENT' | 'OTHER'

/** 核验渠道 */
export type VisitorVerifyChannel = 'MANUAL' | 'DEVICE' | 'THIRD_PARTY'

/** 来访单随行/预约人员概要（列表 VO 内嵌，手机号已脱敏） */
export interface VisitorVerificationGuest {
  id: Id
  appointmentId?: Id
  guestSequence?: number
  guestName?: string
  mobileMasked?: string
  organizationName?: string
  identityType?: string
  isPrimaryContact?: boolean
  checkStatus?: string
}

/** 核验候选：已确认来访单 */
export interface VisitorVerificationVO {
  id: Id
  companyId?: Id
  appointmentNo?: string
  sourceType?: VisitorVerificationSourceType | string
  visitSubject?: string
  visitorId?: Id
  visitorName?: string
  visitorOrgName?: string
  visitorCount?: number
  hostEmployeeId?: Id
  hostDeptId?: Id
  expectedArrivalAt?: string
  expectedLeaveAt?: string
  status?: string
  guests?: VisitorVerificationGuest[]
}

/** 候选列表查询参数（dateFrom/dateTo 为 yyyy-MM-dd） */
export interface VisitorVerificationQueryParams {
  companyId: Id
  keyword?: string
  dateFrom?: string
  dateTo?: string
  pageNum: number
  pageSize: number
}

/** 匹配档案请求 */
export interface VisitorVerificationMatchPayload {
  companyId: Id
  docType: VisitorDocType
  docNo: string
}

/** 匹配档案结果（restricted=true 时页面禁止入厂并禁用确认核验） */
export interface VisitorVerificationMatchResult {
  matched: boolean
  visitorId?: Id
  visitorCode?: string
  visitorName?: string
  unitName?: string
  visitorCategory?: VisitorCategory | string
  visitorStatus?: string
  maskedDocNo?: string
  maskedMobile?: string
  restricted: boolean
}

/** 确认核验建档请求（POST /verify，带 Idempotency-Key） */
export interface VisitorVerificationVerifyPayload {
  companyId: Id
  appointmentId?: Id
  appointmentGuestId?: Id
  docType: VisitorDocType
  docNo: string
  visitorName: string
  unitName?: string
  visitorCategory?: VisitorCategory
  mobile?: string
  verifyChannel: VisitorVerifyChannel
  remark?: string
}

/** 确认核验建档结果（created=true 新建档 / false 复用既有档案） */
export interface VisitorVerificationVerifyResult {
  visitorId: Id
  visitorCode?: string
  visitorName?: string
  unitName?: string
  visitorCategory?: VisitorCategory | string
  maskedDocNo?: string
  maskedMobile?: string
  created: boolean
}

// ---------------------------------------------------------------- 展示口径

export const VISITOR_DOC_TYPE_LABELS: Record<VisitorDocType, string> = {
  ID_CARD: '身份证',
  PASSPORT: '护照',
  HK_MACAO_PASS: '港澳通行证',
  TAIWAN_PASS: '台湾通行证',
  OTHER: '其他'
}

export const VISITOR_CATEGORY_LABELS: Record<VisitorCategory, string> = {
  CUSTOMER: '客户',
  SUPPLIER: '供应商',
  PARTNER: '合作伙伴',
  GOVERNMENT: '政府机构',
  OTHER: '其他'
}

export const VISITOR_VERIFY_CHANNEL_LABELS: Record<VisitorVerifyChannel, string> = {
  MANUAL: '人工',
  DEVICE: '设备',
  THIRD_PARTY: '第三方'
}

export const VISITOR_SOURCE_TYPE_LABELS: Record<string, string> = {
  APPOINTMENT: '预约',
  APPLICATION: '申请',
  WALK_IN: '现场来访'
}

export const VISITOR_PROFILE_STATUS_LABELS: Record<string, string> = {
  ACTIVE: '正常',
  MERGED: '已合并'
}

/** 证件类型文案（未知值原样透出） */
export function docTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return VISITOR_DOC_TYPE_LABELS[value as VisitorDocType] ?? value
}

/** 访客分类文案（未知值原样透出） */
export function visitorCategoryLabel(value?: string | null): string {
  if (!value) return '—'
  return VISITOR_CATEGORY_LABELS[value as VisitorCategory] ?? value
}

/** 来访单来源文案（未知值原样透出） */
export function sourceTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return VISITOR_SOURCE_TYPE_LABELS[value] ?? value
}

/** 访客档案状态文案（未知值原样透出） */
export function profileStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return VISITOR_PROFILE_STATUS_LABELS[value] ?? value
}
