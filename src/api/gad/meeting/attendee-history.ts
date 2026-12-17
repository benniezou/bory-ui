import request from '@/utils/request'

import { normalizeRows, unwrapResponse } from '@/utils/gad/common/response'
import type {
  AttendeeHistoryQuery,
  AttendeeHistoryVO
} from '@/types/gad/meeting/attendee-history'

/**
 * GAD-04 会议管理 - 参会人员变更历史 API（`MeetingAttendeeHistoryController`，基路径 `/gad/meeting/attendee-history`）。
 *
 * - 仅只读查询 `GET /list`，公司隔离且必须指定 meetingId 或 attendeeId 之一；
 * - 返回非分页全量列表（AjaxResult.success(List)），按 operatedAt、id 升序；
 * - 无写接口，不携带 Idempotency-Key。
 */

const BASE_URL = '/gad/meeting/attendee-history'

type Id = string | number

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，参会人员变更历史必须指定公司ID')
  }
  return value
}

function optionalId(value?: Id | null): string | undefined {
  if (value === null || value === undefined) return undefined
  const text = String(value).trim()
  return text === '' ? undefined : text
}

export async function listAttendeeHistories(
  query: AttendeeHistoryQuery
): Promise<AttendeeHistoryVO[]> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId: requireCompany(query.companyId),
      meetingId: optionalId(query.meetingId),
      attendeeId: optionalId(query.attendeeId),
      changeType: query.changeType?.trim() || undefined
    }
  })
  return normalizeRows<AttendeeHistoryVO>(unwrapResponse<unknown>(response))
}
