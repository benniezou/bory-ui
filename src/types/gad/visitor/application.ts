/**
 * GAD-05.3 来访申请域类型（含临时来访 WALK_IN）。
 *
 * 申请与预约共用来访单表、VO 与查询结构（见 `types/gad/visitor/appointment.ts`），
 * 仅在创建入参与列表查询上多出 `sourceType`（APPLICATION / WALK_IN，缺省 APPLICATION），
 * 并额外支持 `POST /{id}/confirm`（被访人确认：APPROVED / REJECTED / RETURNED）。
 */

import type {
  VisitorAppointmentQueryParams,
  VisitorAppointmentUpsertPayload,
  VisitorAppointmentVO
} from './appointment'

export * from './appointment'

export type VisitorApplicationSourceType = 'APPLICATION' | 'WALK_IN'

/** 申请单 VO 与来访单 VO 同构 */
export type VisitorApplicationVO = VisitorAppointmentVO

export type VisitorApplicationDecision = 'APPROVED' | 'REJECTED' | 'RETURNED'

export interface VisitorApplicationQueryParams extends VisitorAppointmentQueryParams {
  sourceType?: VisitorApplicationSourceType | string
}

export interface VisitorApplicationUpsertPayload extends VisitorAppointmentUpsertPayload {
  sourceType?: VisitorApplicationSourceType
}

export interface VisitorApplicationUpdatePayload extends VisitorApplicationUpsertPayload {
  version: number
}

export interface VisitorApplicationConfirmParams {
  companyId: string
  version: number
  decision: VisitorApplicationDecision
  /** 非 APPROVED 时必填 */
  comment?: string
}

export const VISITOR_APPLICATION_SOURCE_TYPE_OPTIONS: Array<{
  value: VisitorApplicationSourceType
  label: string
}> = [
  { value: 'APPLICATION', label: '来访申请' },
  { value: 'WALK_IN', label: '临时来访' }
]
