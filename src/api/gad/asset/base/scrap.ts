import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { AssetScrapForm, AssetScrapQuery, AssetScrapRecord } from '@/types/api/gad/asset/base/scrap'

/** 查询报废记录分页 */
export function listScrap(query: AssetScrapQuery): Promise<TableDataInfo<AssetScrapRecord[]>> {
  return request({ url: '/asset/scrap/list', method: 'get', params: query })
}

/** 查询报废记录详情 */
export function getScrap(id: string): Promise<AjaxResult<AssetScrapRecord>> {
  return request({ url: '/asset/scrap/' + id, method: 'get' })
}

/** 办理报废（返回报废单ID；资产进入 SCRAPPED 终态） */
export function addScrap(data: AssetScrapForm): Promise<AjaxResult<string>> {
  return request({ url: '/asset/scrap', method: 'post', data })
}

export type { AssetScrapRecord }
