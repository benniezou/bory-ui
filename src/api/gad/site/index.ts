import request from '@/utils/request'
import type { AjaxResult, TableDataInfo } from '@/types'
import type {
  SiteChangeLog,
  SiteChangeLogQuery,
  SiteDomainSummary,
  SiteForm,
  SiteMeta,
  SiteMoveForm,
  SiteNode,
  SiteQueryParams,
  SiteReferenceItem,
  SiteSelectableQuery,
  SiteStatusForm,
  SiteUsage,
  SiteUsageForm,
} from '@/types/api/gad/site'

// ==================== 地点树与详情 ====================

/** 查询地点树（keyword/usageCode/status 过滤；命中节点保留全部祖先） */
export function getSiteTree(params?: SiteQueryParams): Promise<AjaxResult<SiteNode[]>> {
  return request({ url: '/site/tree', method: 'get', params })
}

/** 查询地点详情（含用途配置） */
export function getSiteDetail(id: string): Promise<AjaxResult<SiteNode>> {
  return request({ url: '/site/' + id, method: 'get' })
}

/** 查询地点 V2 元数据（五大领域、允许用途、物理类型与子类型约束） */
export function getSiteMeta(): Promise<AjaxResult<SiteMeta>> {
  return request({ url: '/site/meta', method: 'get' })
}

/** 查询五大顶级领域根汇总（节点数与启停统计） */
export function getSiteDomains(): Promise<AjaxResult<SiteDomainSummary[]>> {
  return request({ url: '/site/domains', method: 'get' })
}

/** 查询地点结构化业务引用（删除/停用拦截依据） */
export function getSiteReferences(id: string): Promise<AjaxResult<SiteReferenceItem[]>> {
  return request({ url: '/site/' + id + '/references', method: 'get' })
}

// ==================== 地点维护 ====================

/** 新增地点（物化路径由服务端回填，返回新地点ID） */
export function addSite(data: SiteForm): Promise<AjaxResult<string>> {
  return request({ url: '/site', method: 'post', data })
}

/** 修改地点（编码不可变更；状态变更走父子守卫） */
export function updateSite(id: string, data: SiteForm): Promise<AjaxResult> {
  return request({ url: '/site/' + id, method: 'put', data })
}

/** 移动地点树节点（整棵子树路径与层级重算） */
export function moveSiteNode(data: SiteMoveForm): Promise<AjaxResult> {
  return request({ url: '/site/move', method: 'post', data })
}

/** 启用/停用地点 */
export function changeSiteStatus(id: string, data: SiteStatusForm): Promise<AjaxResult> {
  return request({ url: '/site/' + id + '/status', method: 'post', data })
}

/** 删除地点（存在下级节点时后端拒绝；reason 记入审计日志） */
export function delSite(id: string, reason?: string): Promise<AjaxResult> {
  return request({ url: '/site/' + id, method: 'delete', params: { reason } })
}

// ==================== 用途配置 ====================

/** 查询地点用途配置 */
export function listSiteUsages(siteId: string): Promise<AjaxResult<SiteUsage[]>> {
  return request({ url: '/site/' + siteId + '/usages', method: 'get' })
}

/** 保存地点用途配置（整体重建，必须且只能有一个主要用途） */
export function saveSiteUsages(siteId: string, data: SiteUsageForm[]): Promise<AjaxResult> {
  return request({ url: '/site/' + siteId + '/usages', method: 'put', data })
}

// ==================== 变更审计日志 ====================

/** 分页查询地点变更审计日志（只追加、不可修改、不可删除） */
export function listSiteChangeLogs(
  siteId: string,
  params?: SiteChangeLogQuery
): Promise<TableDataInfo<SiteChangeLog[]>> {
  return request({ url: '/site/' + siteId + '/logs', method: 'get', params })
}

// ==================== 统一选择器 ====================

/** 供仓库、设备、生产、消防、办公等业务模块调用的统一地点选择器接口 */
export function querySelectableSites(params?: SiteSelectableQuery): Promise<AjaxResult<SiteNode[]>> {
  const requestParams = params
    ? {
        ...params,
        locationTypes: Array.isArray(params.locationTypes)
          ? params.locationTypes.join(',')
          : params.locationTypes
      }
    : undefined
  return request({ url: '/site/selectable', method: 'get', params: requestParams })
}

/** 按 ID 回显单个地点（不要求 is_selectable=1，供选择器历史值回显） */
export function getSelectableSite(id: string): Promise<AjaxResult<SiteNode>> {
  return request({ url: '/site/selectable/' + id, method: 'get' })
}
