import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  MrpConvertPayload,
  MrpConvertResult,
  MrpPurchaseSuggestion,
  MrpSuggestionQueryParams,
} from '@/types/api/production/mrp'

/** 采购建议分页列表（按需求日期升序） */
export function listSuggestion(
  query: MrpSuggestionQueryParams
): Promise<TableDataInfo<MrpPurchaseSuggestion[]>> {
  return request({ url: '/production/mrp/list', method: 'get', params: query })
}

/** 忽略建议：仅 OPEN 可忽略，忽略后不再参与净需求扣减 */
export function ignoreSuggestion(id: string): Promise<AjaxResult> {
  return request({ url: '/production/mrp/ignore/' + id, method: 'put' })
}

/** 勾选的 OPEN 建议合并转成一张草稿采购申请 */
export function convertSuggestion(data: MrpConvertPayload): Promise<AjaxResult<MrpConvertResult>> {
  return request({ url: '/production/mrp/convert', method: 'post', data })
}
