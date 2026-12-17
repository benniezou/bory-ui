import request from '@/utils/request'

import {
  activateOfficeSite,
  closeOfficeSite,
  createOfficeSite,
  getOfficeSite,
  getOfficeSitePurposeOptions,
  listOfficeSiteHistories,
  listOfficeSites,
  suspendOfficeSite,
  updateOfficeSite
} from '@/api/gad/office-site'
import {
  mapOfficeLocationActions,
  mapOfficeLocationActionResult,
  mapOfficeLocationDetail,
  mapOfficeLocationHistoryPage,
  mapOfficeLocationPage,
  mapOfficeLocationPurposeOption,
  mapOfficeLocationQueryToBackend,
  toBackendSaveRequest
} from '@/api/gad/office-location.mappers'
import { normalizeGadRows, unwrapGadResponse } from '@/utils/gad/response'
import {
  isStatusHistoryBackendFiltered,
  pickOfficeLocationStatusChanges
} from '@/utils/gad/office-location-history'
import type {
  GadId,
  OfficeLocationAction,
  OfficeLocationActionRequest,
  OfficeLocationActionResult,
  OfficeLocationDetail,
  OfficeLocationHistoryPage,
  OfficeLocationOption,
  OfficeLocationPage,
  OfficeLocationQuery,
  OfficeLocationSaveRequest,
  OfficeLocationStatusHistoryPage,
  OfficeLocationStatusHistoryQuery,
  OfficeLocationUpdateRequest
} from '@/types/gad/office-location'

/**
 * GAD-01 办公场所档案 API（GAD-FE-04.4.6.1）。
 *
 * 文档建议路径是 `/gad/v1/gad01/office-locations`，但当前 `bory-gad` 实际实现是
 * `/gad/base/place`（权限 `gad:base:place:*`）。这里不把建议路径冒充已实现接口：
 * 对外仍暴露 04.4.6 的函数名和视图类型，内部统一适配真实 Controller。
 *
 * 当后端确实迁移到 `/gad/v1/gad01/...` 时，只需要改本文件，不动页面。
 */

const BASE_URL = '/gad/base/place'

export const OFFICE_LOCATION_API_BASE = BASE_URL

function idPath(id: GadId): string {
  return encodeURIComponent(id)
}

export async function listOfficeLocations(
  query: OfficeLocationQuery
): Promise<OfficeLocationPage> {
  const backendQuery = mapOfficeLocationQueryToBackend(query)
  const page = await listOfficeSites(backendQuery)
  return mapOfficeLocationPage(page)
}

export async function getOfficeLocation(
  id: GadId,
  companyId: GadId
): Promise<OfficeLocationDetail> {
  const detail = await getOfficeSite(id, companyId)
  return mapOfficeLocationDetail(detail)
}

export async function createOfficeLocation(
  data: OfficeLocationSaveRequest
): Promise<GadId> {
  return createOfficeSite(toBackendSaveRequest(data))
}

export async function updateOfficeLocation(
  id: GadId,
  data: OfficeLocationUpdateRequest
): Promise<void> {
  const payload = toBackendSaveRequest(data)
  payload.version = data.version
  await updateOfficeSite(id, payload)
}

export async function activateOfficeLocation(
  id: GadId,
  companyId: GadId,
  data: OfficeLocationActionRequest
): Promise<OfficeLocationActionResult> {
  const result = await activateOfficeSite(id, companyId, {
    expectedVersion: data.version,
    idempotencyKey: data.idempotencyKey
  })
  return mapOfficeLocationActionResult(result)
}

export async function suspendOfficeLocation(
  id: GadId,
  companyId: GadId,
  data: OfficeLocationActionRequest
): Promise<OfficeLocationActionResult> {
  const reason = data.reason?.trim() ?? ''
  if (reason === '') {
    throw new Error('暂停办公场所必须填写原因')
  }
  const result = await suspendOfficeSite(id, companyId, reason, {
    expectedVersion: data.version,
    idempotencyKey: data.idempotencyKey
  })
  return mapOfficeLocationActionResult(result)
}

export async function closeOfficeLocation(
  id: GadId,
  companyId: GadId,
  data: OfficeLocationActionRequest
): Promise<OfficeLocationActionResult> {
  const reason = data.reason?.trim() ?? ''
  if (reason === '') {
    throw new Error('关闭办公场所必须填写原因')
  }
  const result = await closeOfficeSite(id, companyId, reason, {
    expectedVersion: data.version,
    idempotencyKey: data.idempotencyKey
  })
  return mapOfficeLocationActionResult(result)
}

export async function listOfficeLocationHistory(
  id: GadId,
  companyId: GadId,
  params: { pageNum: number; pageSize: number }
): Promise<OfficeLocationHistoryPage> {
  const page = await listOfficeSiteHistories(id, companyId, params)
  return mapOfficeLocationHistoryPage(page)
}

/**
 * 状态变更历史。
 *
 * 后端真实端点只有 `/gad/base/place/{id}/histories`，没有 `/status-history`。
 * 这里不虚构端点：请求时附带 `historyType=STATUS` 作为过滤约定，
 * 后端支持后即为服务端过滤；未支持时本函数做一次兜底过滤，并把
 * `backendFiltered=false` 交给页面标注「按条数过滤，非精确分页」。
 *
 * 保留 companyId 显式入参：后端所有 `/gad/base/place` 接口都按公司隔离。
 */
export async function listOfficeLocationStatusHistory(
  id: GadId,
  companyId: GadId,
  params: OfficeLocationStatusHistoryQuery
): Promise<OfficeLocationStatusHistoryPage> {
  const page = await listOfficeSiteHistories(id, companyId, {
    pageNum: params.pageNum,
    pageSize: params.pageSize,
    historyType: 'STATUS'
  })
  const mapped = mapOfficeLocationHistoryPage(page)
  const backendFiltered = isStatusHistoryBackendFiltered(mapped.rows)

  if (backendFiltered) {
    return { rows: mapped.rows, total: mapped.total, backendFiltered }
  }

  const rows = pickOfficeLocationStatusChanges(mapped.rows)
  return {
    rows,
    // 后端忽略过滤参数时，total 是「全部历史」的条数，不能直接当状态历史总数，
    // 否则翻页会出现越翻越空。这里退回当前页过滤后的条数。
    total: rows.length,
    backendFiltered
  }
}

export async function getOfficeLocationPurposeOptions(): Promise<OfficeLocationOption[]> {
  const options = await getOfficeSitePurposeOptions()
  return options.map(mapOfficeLocationPurposeOption)
}

/**
 * 单独的动作可用性接口。
 *
 * 列表和详情通常已经带 `availableActions`；这个接口用于动作前刷新，
 * 避免用户停留过久后仍按旧动作提交。
 */
export async function getOfficeLocationAvailableActions(
  id: GadId,
  companyId: GadId
): Promise<OfficeLocationAction[]> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/available-actions`,
    method: 'get',
    params: { companyId }
  })
  return mapOfficeLocationActions(
    normalizeGadRows<unknown>(unwrapGadResponse<unknown>(response))
  )
}
