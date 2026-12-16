import type { PageDomain } from '../../common'

/* ==================== 人事异动（hr_employee_change，审批/执行双轨） ==================== */

export interface Change {
  id: string
  companyId?: string
  changeNo: string
  employeeId: string
  employmentId: string | null
  /** TRANSFER/PROMOTION/DEMOTION/TERMINATION/OTHER */
  changeType: string
  effectiveDate: string
  reason: string | null
  beforeSnapshot: string | null
  /** 目标快照 JSON 文本（任职异动须含 assignment 节点） */
  afterSnapshot: string | null
  /** DRAFT/PENDING/APPROVED/REJECTED */
  approvalStatus: string
  approvedBy: string | null
  approvedTime: string | null
  /** PENDING/SUCCESS/FAILED */
  executeStatus: string
  executeRemark: string | null
  gmtCreate?: string
  gmtModified?: string
}

/** 人事异动分页查询参数 */
export interface ChangeQuery extends PageDomain {
  employeeId?: string
  changeType?: string
  approvalStatus?: string
  executeStatus?: string
}

/** 人事异动新增入参（create 落 DRAFT + PENDING，审批/执行走专用 PUT 路由） */
export interface ChangeSaveDTO {
  employeeId: string
  employmentId?: string | null
  changeType: string
  effectiveDate: string
  reason?: string | null
  afterSnapshot?: string | null
}
