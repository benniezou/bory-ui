import request from '@/utils/request'
import {
  gadEmployeeSelectorLoader,
  gadLocationSelectorLoader
} from '@/api/gad/common/selector'
import type {
  OfficeSiteActionRequest,
  OfficeSiteActionResult,
  OfficeSiteDetail,
  OfficeSiteHistoryItem,
  OfficeSiteItem,
  OfficeSitePageResult,
  OfficeSitePurposeOption,
  OfficeSiteSaveRequest,
  OfficeSiteSelectOption
} from '@/types/gad/office-site'
import {
  normalizeGadPage,
  normalizeGadRows,
  unwrapGadResponse
} from '@/utils/gad/response'

/**
 * GAD-01 办公场所档案接口（GAD-FE-04.4.1 修正）。
 *
 * 响应不再无条件 `res.data`：BORY 的 request 层可能已解包，也可能仍是 AjaxResult。
 * `unwrapGadResponse` 只在同时看到信封标记与 data 时解包；TableDataInfo（顶层 rows/total）
 * 原样保留，已解包的详情对象也原样返回。
 *
 * companyId 一律显式传；Snowflake ID 全程 string，路径参数不转 number。
 */

const BASE_URL = '/gad/base/place'

function idPath(id: string): string {
  return encodeURIComponent(id)
}

export async function listOfficeSites(params: {
  companyId: string
  pageNum: number
  pageSize: number
  keyword?: string
  purposeCode?: string
  status?: string
}): Promise<OfficeSitePageResult<OfficeSiteItem>> {
  const response = await request({
    url: `${BASE_URL}/list`,
    method: 'get',
    params
  })
  return normalizeGadPage<OfficeSiteItem>(unwrapGadResponse<unknown>(response))
}

export async function getOfficeSite(
  id: string,
  companyId: string
): Promise<OfficeSiteDetail> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'get',
    params: { companyId }
  })
  return unwrapGadResponse<OfficeSiteDetail>(response)
}

export async function createOfficeSite(data: OfficeSiteSaveRequest): Promise<string> {
  const response = await request({
    url: BASE_URL,
    method: 'post',
    data
  })
  return unwrapGadResponse<string>(response)
}

export async function updateOfficeSite(
  id: string,
  data: OfficeSiteSaveRequest
): Promise<void> {
  await request({
    url: `${BASE_URL}/${idPath(id)}`,
    method: 'put',
    data
  })
}

export async function activateOfficeSite(
  id: string,
  companyId: string,
  payload: OfficeSiteActionRequest = {}
): Promise<OfficeSiteActionResult> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/activate`,
    method: 'post',
    params: { companyId },
    data: payload
  })
  return unwrapGadResponse<OfficeSiteActionResult>(response)
}

export async function suspendOfficeSite(
  id: string,
  companyId: string,
  reason: string,
  payload: OfficeSiteActionRequest = {}
): Promise<OfficeSiteActionResult> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/suspend`,
    method: 'post',
    params: { companyId },
    data: { ...payload, reason }
  })
  return unwrapGadResponse<OfficeSiteActionResult>(response)
}

export async function closeOfficeSite(
  id: string,
  companyId: string,
  reason: string,
  payload: OfficeSiteActionRequest = {}
): Promise<OfficeSiteActionResult> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/close`,
    method: 'post',
    params: { companyId },
    data: { ...payload, reason }
  })
  return unwrapGadResponse<OfficeSiteActionResult>(response)
}

export async function listOfficeSiteHistories(
  id: string,
  companyId: string,
  params: { pageNum: number; pageSize: number; historyType?: string }
): Promise<OfficeSitePageResult<OfficeSiteHistoryItem>> {
  const response = await request({
    url: `${BASE_URL}/${idPath(id)}/histories`,
    method: 'get',
    // historyType 是「状态历史」用的过滤约定：后端支持时按类型过滤，
    // 尚未支持时该参数被忽略，调用方需要自己再做一次判定，不能假定生效。
    params: { ...params, companyId }
  })
  return normalizeGadPage<OfficeSiteHistoryItem>(unwrapGadResponse<unknown>(response))
}

export async function getOfficeSitePurposeOptions(): Promise<OfficeSitePurposeOption[]> {
  const response = await request({
    url: `${BASE_URL}/purpose-options`,
    method: 'get'
  })
  return normalizeGadRows<OfficeSitePurposeOption>(unwrapGadResponse<unknown>(response))
}

/**
 * 关联地点选择器（兼容旧调用方）。
 *
 * 统一实现已迁到 `api/gad/common/selector.ts`，这里只做薄委托，
 * 避免同一路径在多个文件里各写一份。
 */
export async function listOfficeSiteLocationOptions(params: {
  companyId: string
  keyword?: string
}): Promise<OfficeSiteSelectOption[]> {
  return gadLocationSelectorLoader.search(params)
}

/**
 * 场所联系人选择器（兼容旧调用方）。
 *
 * 数据由 HRM 提供；GAD 只消费员工 ID，不复制员工主数据。
 */
export async function listOfficeSiteEmployeeOptions(params: {
  companyId: string
  keyword?: string
}): Promise<OfficeSiteSelectOption[]> {
  return gadEmployeeSelectorLoader.search(params)
}
