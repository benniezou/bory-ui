import request from '@/utils/request'

import type { Id, SelectOption, SelectQuery } from '@/types/gad/common/selector'
import type { RemoteSelectLoader } from '@/composables/gad/common/useRemoteSelect'
import { normalizeRows, unwrapResponse } from '@/utils/gad/common/response'

/**
 * GAD 公共选择器 API 适配（GAD-FE-04.4.3）。
 *
 * 只接当前已经存在的选择接口：
 * - 地点：地点主档 `GET /site/selectable`（SiteController#selectable）
 * - 员工：HRM `GET /hrm/employee/list` / `GET /hrm/employee/{id}`（EmployeeController）
 * - 部门：HRM 组织树 `GET /hrm/organization/tree`（OrganizationController）
 *
 * 公司、供应商目前没有公开选择接口，需要时由调用方通过 `loader` prop 注入。
 */

interface SelectRow {
  id: string | number
  name?: string
  label?: string
  code?: string
  status?: string
  parentId?: string | number | null
  disabled?: boolean
  children?: SelectRow[]
  extra?: Record<string, unknown>
}

interface SiteRow {
  id: string | number
  siteCode?: string
  siteName?: string
  status?: string
  parentId?: string | number | null
  nodePath?: string
  nodeLevel?: number
  domainCode?: string
  locationType?: string
  primaryUsage?: string
  isSelectable?: number
  qrContent?: string | null
  longitude?: string | number | null
  latitude?: string | number | null
  address?: string | null
  children?: SiteRow[]
}

interface EmployeeRow {
  id: string | number
  employeeNo?: string
  employeeName?: string
  status?: string
  employeeStatus?: string
  orgId?: string | number | null
}

interface OrgRow {
  id: string | number
  orgCode?: string
  orgName?: string
  status?: string
  parentId?: string | number | null
  children?: OrgRow[]
}

function mapOption(item: SelectRow): SelectOption {
  const id = String(item.id)
  return {
    id,
    label: item.label ?? item.name ?? id,
    code: item.code,
    status: item.status,
    parentId: item.parentId === null || item.parentId === undefined ? null : String(item.parentId),
    disabled:
      item.disabled === true || item.status === 'DISABLED' || item.status === 'INACTIVE',
    extra: item.extra,
    children: item.children?.map(mapOption)
  }
}

/**
 * 地点主档节点映射为选择器选项：
 * 展示文本与 SiteSelector 保持一致（编码 - 名称），非 ENABLED 一律禁用。
 */
function mapSiteOption(item: SiteRow): SelectOption {
  const id = String(item.id)
  const name = item.siteName ?? id
  const children = item.children?.length ? item.children.map(mapSiteOption) : undefined
  return {
    id,
    label: item.siteCode ? `${item.siteCode} - ${name}` : name,
    code: item.siteCode,
    status: item.status,
    parentId: item.parentId === null || item.parentId === undefined ? null : String(item.parentId),
    disabled: item.status !== 'ENABLED',
    extra: {
      siteName: item.siteName,
      siteCode: item.siteCode,
      domainCode: item.domainCode,
      locationType: item.locationType,
      primaryUsage: item.primaryUsage,
      isSelectable: item.isSelectable,
      qrContent: item.qrContent,
      longitude: item.longitude,
      latitude: item.latitude,
      address: item.address,
      nodePath: item.nodePath,
      nodeLevel: item.nodeLevel
    },
    children
  }
}

function mapEmployeeOption(item: EmployeeRow): SelectOption {
  const id = String(item.id)
  const name = item.employeeName ?? id
  const status = item.status ?? item.employeeStatus
  return {
    id,
    label: item.employeeNo ? `${item.employeeNo} - ${name}` : name,
    code: item.employeeNo,
    status,
    parentId: item.orgId === null || item.orgId === undefined ? null : String(item.orgId),
    disabled: status !== undefined && status !== 'ACTIVE',
    extra: { employeeNo: item.employeeNo, employeeName: item.employeeName, orgId: item.orgId }
  }
}

function mapOrgOption(item: OrgRow): SelectOption {
  const id = String(item.id)
  const name = item.orgName ?? id
  return {
    id,
    label: item.orgCode ? `${item.orgCode} - ${name}` : name,
    code: item.orgCode,
    status: item.status,
    parentId: item.parentId === null || item.parentId === undefined ? null : String(item.parentId),
    disabled: item.status !== undefined && item.status !== 'ACTIVE',
    extra: { orgName: item.orgName, orgCode: item.orgCode },
    children: item.children?.length ? item.children.map(mapOrgOption) : undefined
  }
}

function toOptions(value: unknown): SelectOption[] {
  return normalizeRows<SelectRow>(value).map(mapOption)
}

function filterOrgRows(rows: OrgRow[], keyword: string): OrgRow[] {
  const lower = keyword.toLowerCase()
  const result: OrgRow[] = []
  rows.forEach((row) => {
    const children = row.children?.length ? filterOrgRows(row.children, keyword) : []
    const matched =
      (row.orgName ?? '').toLowerCase().includes(lower) ||
      (row.orgCode ?? '').toLowerCase().includes(lower)
    if (matched || children.length > 0) {
      result.push({ ...row, children })
    }
  })
  return result
}

function findOrgRow(rows: OrgRow[], id: string): OrgRow | undefined {
  for (const row of rows) {
    if (String(row.id) === id) return row
    if (row.children?.length) {
      const hit = findOrgRow(row.children, id)
      if (hit) return hit
    }
  }
  return undefined
}

async function searchOptions(
  url: string,
  query: SelectQuery,
  signal?: AbortSignal
): Promise<SelectOption[]> {
  const response = await request({
    url,
    method: 'get',
    params: {
      companyId: query.companyId,
      keyword: query.keyword?.trim() === '' ? undefined : query.keyword,
      parentId: query.parentId,
      pageNum: query.pageNum,
      pageSize: query.pageSize,
      includeDisabled: query.includeDisabled
    },
    signal
  })
  return toOptions(unwrapResponse<unknown>(response))
}

async function searchEmployeeOptions(
  query: SelectQuery,
  signal?: AbortSignal
): Promise<SelectOption[]> {
  const keyword = query.keyword?.trim()
  const response = await request({
    url: '/hrm/employee/list',
    method: 'get',
    params: {
      pageNum: query.pageNum ?? 1,
      pageSize: query.pageSize ?? 20,
      employeeName: keyword === '' ? undefined : keyword,
      orgId: query.parentId || undefined
    },
    signal
  })
  return normalizeRows<EmployeeRow>(unwrapResponse<unknown>(response)).map(mapEmployeeOption)
}

async function fetchOrgRows(signal?: AbortSignal): Promise<OrgRow[]> {
  const response = await request({
    url: '/hrm/organization/tree',
    method: 'get',
    signal
  })
  return normalizeRows<OrgRow>(unwrapResponse<unknown>(response))
}

async function searchOrgOptions(
  query: SelectQuery,
  signal?: AbortSignal
): Promise<SelectOption[]> {
  const rows = await fetchOrgRows(signal)
  const keyword = query.keyword?.trim() ?? ''
  const filtered = keyword ? filterOrgRows(rows, keyword) : rows
  return filtered.map(mapOrgOption)
}

async function loadEmployeeSelected(
  id: Id,
  _companyId?: Id,
  signal?: AbortSignal
): Promise<SelectOption | null> {
  try {
    const response = await request({
      url: `/hrm/employee/${encodeURIComponent(String(id))}`,
      method: 'get',
      signal
    })
    const data = unwrapResponse<EmployeeRow | null>(response)
    if (!data || typeof data !== 'object' || data.id === undefined || data.id === null) return null
    return mapEmployeeOption(data)
  } catch {
    return null
  }
}

async function loadOrgSelected(
  id: Id,
  _companyId?: Id,
  signal?: AbortSignal
): Promise<SelectOption | null> {
  try {
    const rows = await fetchOrgRows(signal)
    const hit = findOrgRow(rows, String(id))
    return hit ? mapOrgOption(hit) : null
  } catch {
    return null
  }
}

/**
 * 地点选择器改走现有地点主档（site）：
 * `/site/selectable` 无权限注解、返回带 children 的树，可直接映射为树形选项。
 * site 表没有 company_id，companyId 不参与查询；公司隔离由办公场所/服务商档案自身承担。
 */
async function searchSiteOptions(
  query: SelectQuery,
  signal?: AbortSignal
): Promise<SelectOption[]> {
  const keyword = query.keyword?.trim()
  const locationTypes = query.locationTypes?.filter((item) => item)
  const response = await request({
    url: '/site/selectable',
    method: 'get',
    params: {
      keyword: keyword === '' ? undefined : keyword,
      parentId: query.parentId || undefined,
      domainCode: query.domainCode || undefined,
      usageCode: query.usageCode || undefined,
      locationTypes: locationTypes && locationTypes.length > 0 ? locationTypes.join(',') : undefined,
      excludeRoots: query.excludeRoots === false ? false : undefined,
      onlyEnabled: query.includeDisabled === true ? false : true
    },
    signal
  })
  return normalizeRows<SiteRow>(unwrapResponse<unknown>(response)).map(mapSiteOption)
}

async function loadSiteSelected(
  id: Id,
  _companyId?: Id,
  signal?: AbortSignal
): Promise<SelectOption | null> {
  try {
    const response = await request({
      url: `/site/selectable/${encodeURIComponent(String(id))}`,
      method: 'get',
      signal
    })
    const data = unwrapResponse<SiteRow | null>(response)
    if (!data || typeof data !== 'object' || data.id === undefined || data.id === null) return null
    return mapSiteOption(data)
  } catch {
    return null
  }
}

export const locationSelectorLoader: RemoteSelectLoader = {
  search: (query, signal) => searchSiteOptions(query, signal),
  loadSelected: (id, companyId, signal) => loadSiteSelected(id, companyId, signal)
}

export const employeeSelectorLoader: RemoteSelectLoader = {
  search: (query, signal) => searchEmployeeOptions(query, signal),
  loadSelected: (id, companyId, signal) => loadEmployeeSelected(id, companyId, signal)
}

export const departmentSelectorLoader: RemoteSelectLoader = {
  search: (query, signal) => searchOrgOptions(query, signal),
  loadSelected: (id, companyId, signal) => loadOrgSelected(id, companyId, signal)
}


interface UserRow {
  userId?: string | number
  id?: string | number
  userName?: string
  nickName?: string
  cnName?: string
  status?: string
}

interface DriverRow {
  id?: string | number
  employeeNo?: string | null
  employeeName?: string
  driverStatus?: string
}

interface VisitorProfileRow {
  id?: string | number
  visitorCode?: string
  visitorName?: string
  visitorStatus?: string
}

interface RoleRow {
  roleId?: string | number
  id?: string | number
  roleName?: string
  roleKey?: string
  status?: string
}

function mapUserOption(item: UserRow): SelectOption {
  const id = String(item.userId ?? item.id ?? '')
  const name = item.cnName || item.nickName || item.userName || id
  return {
    id,
    label: name,
    status: item.status,
    disabled: item.status !== undefined && item.status !== '0',
    extra: { userName: item.userName, cnName: item.cnName, nickName: item.nickName }
  }
}

function mapDriverOption(item: DriverRow): SelectOption {
  const id = String(item.id ?? '')
  const name = item.employeeName || id
  const label = item.employeeNo ? `${item.employeeNo} - ${name}` : name
  return {
    id,
    label,
    status: item.driverStatus,
    disabled: item.driverStatus !== undefined && item.driverStatus !== 'ACTIVE',
    extra: { employeeNo: item.employeeNo, employeeName: item.employeeName }
  }
}

function mapRoleOption(item: RoleRow): SelectOption {
  const id = String(item.roleId ?? item.id ?? '')
  const name = item.roleName || item.roleKey || id
  return {
    id,
    label: name,
    code: item.roleKey,
    status: item.status,
    disabled: item.status !== undefined && item.status !== '0',
    extra: { roleName: item.roleName, roleKey: item.roleKey }
  }
}

function mapVisitorProfileOption(item: VisitorProfileRow): SelectOption {
  const id = String(item.id ?? '')
  const name = item.visitorName || id
  const label = item.visitorCode ? `${item.visitorCode} - ${name}` : name
  return {
    id,
    label,
    status: item.visitorStatus,
    disabled: item.visitorStatus !== undefined && item.visitorStatus !== 'ACTIVE',
    extra: { visitorCode: item.visitorCode, visitorName: item.visitorName }
  }
}

async function searchUserOptions(
  query: SelectQuery,
  signal?: AbortSignal
): Promise<SelectOption[]> {
  const keyword = query.keyword?.trim()
  const response = await request({
    url: '/system/user/list',
    method: 'get',
    params: {
      pageNum: query.pageNum ?? 1,
      pageSize: query.pageSize ?? 20,
      userName: keyword === '' ? undefined : keyword,
      status: query.includeDisabled === true ? undefined : '0'
    },
    signal
  })
  return normalizeRows<UserRow>(unwrapResponse<unknown>(response))
    .filter((row) => row.userId !== undefined || row.id !== undefined)
    .map(mapUserOption)
}

async function loadUserSelected(
  id: Id,
  _companyId?: Id,
  signal?: AbortSignal
): Promise<SelectOption | null> {
  try {
    const response = await request({
      url: `/system/user/${encodeURIComponent(String(id))}`,
      method: 'get',
      signal
    })
    const data = unwrapResponse<UserRow | null>(response)
    if (!data || (data.userId === undefined && data.id === undefined)) return null
    return mapUserOption(data)
  } catch {
    return null
  }
}

async function searchRoleOptions(
  query: SelectQuery,
  signal?: AbortSignal
): Promise<SelectOption[]> {
  const keyword = query.keyword?.trim()
  const response = await request({
    url: '/system/role/list',
    method: 'get',
    params: {
      pageNum: query.pageNum ?? 1,
      pageSize: query.pageSize ?? 20,
      roleName: keyword === '' ? undefined : keyword,
      status: query.includeDisabled === true ? undefined : '0'
    },
    signal
  })
  return normalizeRows<RoleRow>(unwrapResponse<unknown>(response))
    .filter((row) => row.roleId !== undefined || row.id !== undefined)
    .map(mapRoleOption)
}

async function loadRoleSelected(
  id: Id,
  _companyId?: Id,
  signal?: AbortSignal
): Promise<SelectOption | null> {
  try {
    const response = await request({
      url: `/system/role/${encodeURIComponent(String(id))}`,
      method: 'get',
      signal
    })
    const data = unwrapResponse<RoleRow | null>(response)
    if (!data || (data.roleId === undefined && data.id === undefined)) return null
    return mapRoleOption(data)
  } catch {
    return null
  }
}

async function searchDriverOptions(
  query: SelectQuery,
  signal?: AbortSignal
): Promise<SelectOption[]> {
  if (!query.companyId) return []
  const keyword = query.keyword?.trim()
  const response = await request({
    url: '/gad/vehicle/driver/list',
    method: 'get',
    params: {
      companyId: query.companyId,
      keyword: keyword === '' ? undefined : keyword,
      pageNum: query.pageNum ?? 1,
      pageSize: query.pageSize ?? 20
    },
    signal
  })
  return normalizeRows<DriverRow>(unwrapResponse<unknown>(response))
    .filter((row) => row.id !== undefined)
    .map(mapDriverOption)
}

async function loadDriverSelected(
  id: Id,
  companyId?: Id,
  signal?: AbortSignal
): Promise<SelectOption | null> {
  if (!companyId) return null
  try {
    const response = await request({
      url: `/gad/vehicle/driver/${encodeURIComponent(String(id))}`,
      method: 'get',
      params: { companyId },
      signal
    })
    const data = unwrapResponse<DriverRow | null>(response)
    if (!data || data.id === undefined) return null
    return mapDriverOption(data)
  } catch {
    return null
  }
}

async function searchVisitorProfileOptions(
  query: SelectQuery,
  signal?: AbortSignal
): Promise<SelectOption[]> {
  if (!query.companyId) return []
  const keyword = query.keyword?.trim()
  const response = await request({
    url: '/gad/visitor/profile/list',
    method: 'get',
    params: {
      companyId: query.companyId,
      keyword: keyword === '' ? undefined : keyword,
      pageNum: query.pageNum ?? 1,
      pageSize: query.pageSize ?? 20
    },
    signal
  })
  return normalizeRows<VisitorProfileRow>(unwrapResponse<unknown>(response))
    .filter((row) => row.id !== undefined)
    .map(mapVisitorProfileOption)
}

async function loadVisitorProfileSelected(
  id: Id,
  companyId?: Id,
  signal?: AbortSignal
): Promise<SelectOption | null> {
  if (!companyId) return null
  try {
    const response = await request({
      url: `/gad/visitor/profile/${encodeURIComponent(String(id))}`,
      method: 'get',
      params: { companyId },
      signal
    })
    const data = unwrapResponse<VisitorProfileRow | null>(response)
    if (!data || data.id === undefined) return null
    return mapVisitorProfileOption(data)
  } catch {
    return null
  }
}

export const userSelectorLoader: RemoteSelectLoader = {
  search: (query, signal) => searchUserOptions(query, signal),
  loadSelected: (id, companyId, signal) => loadUserSelected(id, companyId, signal)
}

export const roleSelectorLoader: RemoteSelectLoader = {
  search: (query, signal) => searchRoleOptions(query, signal),
  loadSelected: (id, companyId, signal) => loadRoleSelected(id, companyId, signal)
}

export const driverSelectorLoader: RemoteSelectLoader = {
  search: (query, signal) => searchDriverOptions(query, signal),
  loadSelected: (id, companyId, signal) => loadDriverSelected(id, companyId, signal)
}

export const visitorProfileSelectorLoader: RemoteSelectLoader = {
  search: (query, signal) => searchVisitorProfileOptions(query, signal),
  loadSelected: (id, companyId, signal) => loadVisitorProfileSelected(id, companyId, signal)
}

/**
 * 公司 / 供应商尚未接入后端时的显式失败 loader。
 * 组件会显示错误和重试入口，不会静默返回假选项。
 */
export function createUnavailableSelectorLoader(resourceLabel: string): RemoteSelectLoader {
  return {
    search: async () => {
      throw new Error(`${resourceLabel}选择接口尚未接入`)
    },
    loadSelected: async () => null
  }
}
