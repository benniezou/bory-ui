import request from '@/utils/request'

import { normalizePage, unwrapResponse } from '@/utils/gad/common/response'
import type { PageResult } from '@/types/gad/common/api'
import type { VehicleHistoryQuery, VehicleHistoryVO } from '@/types/gad/vehicle/history'

/**
 * GAD-08 车辆业务历史 API（`/gad/vehicle/history`）。
 *
 * - 只读查询：列表分页 + 详情，按公司隔离；
 * - fromTime / toTime 为 LocalDateTime 查询参数，GET 时转为 ISO `T` 分隔格式。
 */

const BASE_URL = '/gad/vehicle/history'

type Id = string | number

function idPath(id: Id): string {
  return encodeURIComponent(String(id))
}

function requireCompany(companyId?: Id | null): string {
  const value = companyId === null || companyId === undefined ? '' : String(companyId).trim()
  if (value === '') {
    throw new Error('缺少公司上下文，车辆业务历史必须按公司隔离查询')
  }
  return value
}

function toQueryDateTime(value?: string | null): string | undefined {
  const text = (value ?? '').trim()
  if (text === '') return undefined
  return text.replace('T', ' ').replace(' ', 'T').slice(0, 19)
}

export async function listVehicleHistories(
  query: VehicleHistoryQuery
): Promise<PageResult<VehicleHistoryVO>> {
  const companyId = requireCompany(query.companyId)
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params: {
      companyId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      businessType: query.businessType?.trim() || undefined,
      businessId: query.businessId?.trim() || undefined,
      changeType: query.changeType?.trim() || undefined,
      operatorId: query.operatorId?.trim() || undefined,
      fromTime: toQueryDateTime(query.fromTime),
      toTime: toQueryDateTime(query.toTime)
    }
  })
  return normalizePage<VehicleHistoryVO>(unwrapResponse<unknown>(response))
}

export async function getVehicleHistory(id: Id, companyId: Id): Promise<VehicleHistoryVO> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId: requireCompany(companyId) }
  })
  return unwrapResponse<VehicleHistoryVO>(response)
}
