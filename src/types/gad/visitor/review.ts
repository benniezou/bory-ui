/**
 * GAD-05.4 来访审核域类型。
 *
 * 审核列表与预约共用 `VisitorAppointmentQuery`（status 空 = 仅 SUBMITTED，ALL = 全部），
 * 详情节与预约同构；审核动作拆成 confirm / reject / return 三个端点，
 * 驳回与退回必须填写意见（服务端校验）。
 */

import type {
  Id,
  VisitorAppointmentStatus,
  VisitorAppointmentVO
} from './appointment'
import { VISITOR_APPOINTMENT_STATUS_LABELS } from './appointment'

/** 审核列表 / 详情 VO 与来访单 VO 同构 */
export type VisitorReviewVO = VisitorAppointmentVO

export type VisitorReviewAction = 'confirm' | 'reject' | 'return'

export interface VisitorReviewQueryParams {
  companyId: Id
  keyword?: string
  /** 空串或 undefined = 仅待审核；ALL = 全部状态 */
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

export interface VisitorReviewActionParams {
  companyId: Id
  version: number
  /** confirm 可选；reject / return 必填 */
  comment?: string
}

const REVIEW_STATUS_ORDER: VisitorAppointmentStatus[] = [
  'SUBMITTED',
  'CONFIRMED',
  'REJECTED',
  'DRAFT',
  'CANCELLED',
  'ARRIVED',
  'COMPLETED',
  'NO_SHOW'
]

/** 审核页状态下拉：空值=待审核（默认）、ALL=全部、其余按状态枚举 */
export const VISITOR_REVIEW_STATUS_FILTER_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '', label: '待审核（默认）' },
  { value: 'ALL', label: '全部' },
  ...REVIEW_STATUS_ORDER.map((status: VisitorAppointmentStatus) => ({
    value: status as string,
    label: VISITOR_APPOINTMENT_STATUS_LABELS[status]
  }))
]
