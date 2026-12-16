import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { AssetChangeForm, AssetChangeQuery, AssetChangeRecord } from '@/types/api/gad/asset/base/change'

/** 查询变更记录分页 */
export function listChange(query: AssetChangeQuery): Promise<TableDataInfo<AssetChangeRecord[]>> {
  return request({ url: '/asset/change/list', method: 'get', params: query })
}

/** 查询变更记录详情 */
export function getChange(id: string): Promise<AjaxResult<AssetChangeRecord>> {
  return request({ url: '/asset/change/' + id, method: 'get' })
}

/** 登记变更（领用/转移/退库/状态变更，返回变更单ID） */
export function addChange(data: AssetChangeForm): Promise<AjaxResult<string>> {
  return request({ url: '/asset/change', method: 'post', data })
}

export type { AssetChangeRecord }
