import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  AssetCapitalization,
  AssetCapitalizationConfirmForm,
  AssetCapitalizationDetail,
  AssetCapitalizationQuery,
} from '@/types/api/gad/asset/base/capitalization'

/** 查询待转固池分页 */
export function listCapitalization(
  query: AssetCapitalizationQuery,
): Promise<TableDataInfo<AssetCapitalization[]>> {
  return request({ url: '/asset/capitalization/list', method: 'get', params: query })
}

/** 查询池行详情（含剩余可转固量） */
export function getCapitalization(id: string): Promise<AjaxResult<AssetCapitalizationDetail>> {
  return request({ url: '/asset/capitalization/' + id, method: 'get' })
}

/** 转固确认（建 N 张资产卡，返回本次新建的资产ID列表） */
export function confirmCapitalization(
  id: string,
  data: AssetCapitalizationConfirmForm,
): Promise<AjaxResult<string[]>> {
  return request({ url: '/asset/capitalization/' + id + '/confirm', method: 'post', data })
}

/** 放弃转固（仅未转固的池行可放弃，reason 落 discard_reason） */
export function discardCapitalization(id: string, reason: string): Promise<AjaxResult> {
  return request({ url: '/asset/capitalization/' + id + '/discard', method: 'post', data: { discardReason: reason } })
}

export type { AssetCapitalization }
