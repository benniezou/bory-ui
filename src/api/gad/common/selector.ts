import request from '@/utils/request'

import type { Id, SelectOption, SelectQuery } from '@/types/gad/common/selector'
import type { RemoteSelectLoader } from '@/composables/gad/common/useRemoteSelect'
import { normalizeRows, unwrapResponse } from '@/utils/gad/common/response'

/**
 * GAD 公共选择器 API 适配（GAD-FE-04.4.3）。
 *
 * 只接当前已经存在的选择接口：
 * - 地点：复用地点主档 site 的 `GET /site/selectable`（SiteController#selectable）
 * - 员工：HRM `/hr/v1/employees/select-options`
 *
 * 公司、部门、供应商目前没有公开选择接口，本文件不提供默认假路径；
 * 需要时由调用方通过 `loader` prop 注入，或等对应后端接口落地后再补。
 *
 * 设计文档里的 `/api/gad/v1/common/selectors/*` 是建议路径，当前 BORY 后端没有这些 Controller，
 * 不能在正式代码里冒充已存在接口。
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
  children?: SiteRow[]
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
    children
  }
}

function toOptions(value: unknown): SelectOption[] {
  return normalizeRows<SelectRow>(value).map(mapOption)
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
  const response = await request({
    url: '/site/selectable',
    method: 'get',
    params: {
      keyword: keyword === '' ? undefined : keyword,
      parentId: query.parentId || undefined,
      onlyEnabled: query.includeDisabled === true ? false : true
    },
    signal
  })
  return normalizeRows<SiteRow>(unwrapResponse<unknown>(response)).map(mapSiteOption)
}

/**
 * 地点主档 / HRM 只提供列表选择接口，没有“按 ID 查单个选项”的公开接口。
 * 编辑回显由详情里的名称或调用方的 fallbackLabel 兜底；返回 null 表示无法确认该 ID，
 * 页面应展示为历史值而不是把它当成可重新选择的选项。
 */
async function loadSelectedById(): Promise<SelectOption | null> {
  return null
}

export const locationSelectorLoader: RemoteSelectLoader = {
  search: (query, signal) => searchSiteOptions(query, signal),
  loadSelected: (_id: Id) => loadSelectedById()
}

export const employeeSelectorLoader: RemoteSelectLoader = {
  search: (query, signal) => searchOptions('/hr/v1/employees/select-options', query, signal),
  loadSelected: (_id: Id) => loadSelectedById()
}

/**
 * 公司 / 部门 / 供应商尚未接入后端时的显式失败 loader。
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
