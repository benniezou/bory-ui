import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  AssetDetail,
  AssetInfo,
  AssetInfoForm,
  AssetInfoQuery,
  AssetStats,
  AssetTimeline,
} from '@/types/api/gad/asset/base/info'

/** 查询资产分页列表 */
export function listAsset(query: AssetInfoQuery): Promise<TableDataInfo<AssetInfo[]>> {
  return request({ url: '/asset/info/list', method: 'get', params: query })
}

/** 查询资产统计卡片（总数/在用/维修中/净值合计） */
export function getAssetStats(): Promise<AjaxResult<AssetStats>> {
  return request({ url: '/asset/info/stats', method: 'get' })
}

/** 查询资产下拉选项（排除已报废，可按关键字过滤） */
export function listAssetOptions(keyword?: string): Promise<AjaxResult<AssetInfo[]>> {
  return request({ url: '/asset/info/options', method: 'get', params: { keyword } })
}

/** 查询资产详情（主档 + 分类扩展 + 采购关联 + 可生产产品） */
export function getAsset(id: string): Promise<AjaxResult<AssetDetail>> {
  return request({ url: '/asset/info/' + id, method: 'get' })
}

/** 查询资产时间线（变更/点检/维修/折旧/报废） */
export function getAssetTimeline(id: string): Promise<AjaxResult<AssetTimeline[]>> {
  return request({ url: '/asset/info/' + id + '/timeline', method: 'get' })
}

/** 资产建档（返回资产ID） */
export function addAsset(data: AssetInfoForm): Promise<AjaxResult<string>> {
  return request({ url: '/asset/info', method: 'post', data })
}

/** 资产主档编辑（扩展/产品/采购关联仅建档时维护） */
export function updateAsset(data: AssetInfoForm): Promise<AjaxResult> {
  return request({ url: '/asset/info', method: 'put', data })
}

/** 资产逻辑删除（仅闲置、无折旧、无业务记录） */
export function delAsset(id: string): Promise<AjaxResult> {
  return request({ url: '/asset/info/' + id, method: 'delete' })
}

export type { AssetInfo }
