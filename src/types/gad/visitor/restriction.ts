/**
 * GAD-05 访客管理 - 限制名单类型（对齐后端 `/gad/visitor/restriction` 合同）。
 *
 * 口径：
 * - 限制名单需由提出人以外的审批人复核确认（PENDING → ACTIVE）；
 * - 驳回/撤销原因必填；延期带乐观锁 version 与新的生效截止时间；
 * - reviews 为复核/延期/撤销审计轨迹。
 */

export type Id = string

/** 限制类型 */
export type RestrictionType = 'DENY' | 'REVIEW' | 'RESTRICTED_ACCESS'

/** 限制状态 */
export type RestrictionStatus = 'PENDING' | 'ACTIVE' | 'EXPIRED' | 'REVOKED'

/** 限制依据编码 */
export type RestrictionReasonCode = 'OTHER' | 'SECURITY_VIOLATION' | 'HARASSMENT' | 'LEGAL_RECORD'

/** 复核动作 */
export type RestrictionReviewAction = 'CONFIRM' | 'REJECT' | 'EXTEND' | 'REVOKE'

/** 复核结论 */
export type RestrictionReviewResult = 'APPROVED' | 'REJECTED'

/** 复核轨迹（详情 reviews） */
export interface VisitorRestrictionReviewVO {
  id: Id
  restrictionId?: Id
  reviewAction: RestrictionReviewAction
  reviewResult?: RestrictionReviewResult | string
  reviewerId?: string
  reviewReason?: string
  reviewedAt?: string
}

/** 与后端 `VisitorRestrictionVO` 字段一一对应 */
export interface VisitorRestrictionVO {
  id: Id
  companyId: Id
  visitorId: Id
  visitorName?: string
  restrictionType: RestrictionType
  reasonCode?: RestrictionReasonCode | string
  restrictionReason?: string
  evidenceRef?: string
  sourceExceptionId?: Id
  scope?: string
  effectiveFrom?: string
  effectiveTo?: string
  status: RestrictionStatus
  proposedBy?: string
  confirmedBy?: string
  confirmedAt?: string
  revokeReason?: string
  revokedBy?: string
  revokedAt?: string
  remark?: string
  createdBy?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
  version?: number
  reviews?: VisitorRestrictionReviewVO[]
}

/** 申请限制请求体（POST `/gad/visitor/restriction`） */
export interface VisitorRestrictionCreatePayload {
  companyId: Id
  visitorId: Id
  restrictionType: RestrictionType
  reasonCode: RestrictionReasonCode
  restrictionReason: string
  /** 限制依据（必填，≤500） */
  evidenceRef: string
  sourceExceptionId?: Id
  /** 可空：缺省取当前时间 */
  effectiveFrom?: string
  /** 可空：缺省默认 1 年 */
  effectiveTo?: string
}

/** 复核确认（POST `/{id}/confirm`，query 参数） */
export interface VisitorRestrictionConfirmParams {
  companyId: Id
  version: number
  note?: string
}

/** 驳回/撤销（POST `/{id}/reject`、`/{id}/revoke`，query 参数，reason 必填） */
export interface VisitorRestrictionReasonParams {
  companyId: Id
  version: number
  reason: string
}

/** 延期（POST `/{id}/extend`，body） */
export interface VisitorRestrictionExtendPayload {
  companyId: Id
  version: number
  newEffectiveTo: string
  reason?: string
}

export interface VisitorRestrictionQueryParams {
  companyId: Id
  keyword?: string
  restrictionType?: string
  status?: string
  pageNum: number
  pageSize: number
}

export interface VisitorRestrictionPage {
  rows: VisitorRestrictionVO[]
  total: number
}

// ---------------------------------------------------------------- 展示口径

export const RESTRICTION_TYPE_LABELS: Record<RestrictionType, string> = {
  DENY: '禁止入厂',
  REVIEW: '入厂需复核',
  RESTRICTED_ACCESS: '限制区域'
}

export const RESTRICTION_STATUS_LABELS: Record<RestrictionStatus, string> = {
  PENDING: '待复核',
  ACTIVE: '生效中',
  EXPIRED: '已过期',
  REVOKED: '已撤销'
}

export const RESTRICTION_REASON_CODE_LABELS: Record<RestrictionReasonCode, string> = {
  OTHER: '其他',
  SECURITY_VIOLATION: '安全违规',
  HARASSMENT: '骚扰',
  LEGAL_RECORD: '法律记录'
}

export const RESTRICTION_REVIEW_ACTION_LABELS: Record<RestrictionReviewAction, string> = {
  CONFIRM: '复核确认',
  REJECT: '驳回',
  EXTEND: '延期',
  REVOKE: '撤销'
}

export const RESTRICTION_REVIEW_RESULT_LABELS: Record<RestrictionReviewResult, string> = {
  APPROVED: '通过',
  REJECTED: '未通过'
}
