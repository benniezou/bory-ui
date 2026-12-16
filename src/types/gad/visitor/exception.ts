/**
 * GAD-05 访客管理 - 异常事件类型（对齐后端 `/gad/visitor/exception` 合同）。
 *
 * 口径：异常事件状态机 OPEN → PROCESSING → RESOLVED → CLOSED，
 * 各动作带乐观锁 version，由后端强校验状态合法性。
 */

export type Id = string

/** 异常级别 */
export type VisitorExceptionSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'

/** 异常状态 */
export type VisitorExceptionStatus = 'OPEN' | 'PROCESSING' | 'RESOLVED' | 'CLOSED'

/** 与后端 `VisitorExceptionVO` 字段一一对应 */
export interface VisitorExceptionVO {
  id: Id
  companyId: Id
  exceptionNo: string
  visitorId?: Id
  appointmentId?: Id
  checkinId?: Id
  exceptionType: string
  severity: VisitorExceptionSeverity
  description: string
  occurredAt?: string
  reportedBy?: string
  assignedTo?: string
  status: VisitorExceptionStatus
  resolution?: string
  resolvedBy?: string
  resolvedAt?: string
  verifiedBy?: string
  verifiedAt?: string
  remark?: string
  createdBy?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
  version?: number
}

/** 登记异常请求体（POST `/gad/visitor/exception`） */
export interface VisitorExceptionCreatePayload {
  companyId: Id
  visitorId?: Id
  appointmentId?: Id
  checkinId?: Id
  exceptionType: string
  severity: VisitorExceptionSeverity
  description: string
  /** 可空：缺省取当前时间 */
  occurredAt?: string
  assignedTo?: string
  remark?: string
}

/** 处理（POST `/{id}/process`，query 参数；assignedTo 留空表示由当前操作人处理） */
export interface VisitorExceptionProcessParams {
  companyId: Id
  version: number
  assignedTo?: string
}

/** 解决（POST `/{id}/resolve`，query 参数） */
export interface VisitorExceptionResolveParams {
  companyId: Id
  version: number
  resolution: string
}

/** 关闭验证（POST `/{id}/verify`，query 参数） */
export interface VisitorExceptionVerifyParams {
  companyId: Id
  version: number
  comment?: string
}

export interface VisitorExceptionQueryParams {
  companyId: Id
  keyword?: string
  exceptionType?: string
  severity?: string
  status?: string
  dateFrom?: string
  dateTo?: string
  pageNum: number
  pageSize: number
}

export interface VisitorExceptionPage {
  rows: VisitorExceptionVO[]
  total: number
}

// ---------------------------------------------------------------- 展示口径

export const EXCEPTION_SEVERITY_LABELS: Record<VisitorExceptionSeverity, string> = {
  LOW: '低',
  MEDIUM: '中',
  HIGH: '高',
  CRITICAL: '紧急'
}

export const EXCEPTION_STATUS_LABELS: Record<VisitorExceptionStatus, string> = {
  OPEN: '待处理',
  PROCESSING: '处理中',
  RESOLVED: '已解决',
  CLOSED: '已关闭'
}
