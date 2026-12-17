import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  MrpProductionSuggestion,
  MrpProductionSuggestionQueryParams,
  MrpPushPayload,
  MrpPushResult,
} from '@/types/api/production/mrpSuggestion'

/** 生产建议分页列表（单号/物料/状态/批次/根工单过滤，需求日期升序） */
export function listProductionSuggestion(
  query: MrpProductionSuggestionQueryParams
): Promise<TableDataInfo<MrpProductionSuggestion[]>> {
  return request({ url: '/production/mrp/suggestion/list', method: 'get', params: query })
}

/** 忽略生产建议：仅 OPEN 可忽略，忽略后不再参与供应扣减 */
export function ignoreProductionSuggestion(id: string): Promise<AjaxResult> {
  return request({ url: '/production/mrp/suggestion/ignore/' + id, method: 'put' })
}

/** 勾选建议合单下推建工单（按 BOM 层级由父到子） */
export function pushProductionSuggestion(data: MrpPushPayload): Promise<AjaxResult<MrpPushResult>> {
  return request({ url: '/production/mrp/suggestion/push', method: 'post', data })
}
