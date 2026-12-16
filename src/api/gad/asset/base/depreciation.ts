import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  AssetDepreciation,
  AssetDepreciationDetailResult,
  AssetDepreciationPreviewForm,
  AssetDepreciationPreviewResult,
  AssetDepreciationQuery,
  AssetDepreciationReverseForm,
  AssetDepreciationRunForm,
} from '@/types/api/gad/asset/base/depreciation'

/** 查询折旧批次分页 */
export function listDepreciation(query: AssetDepreciationQuery): Promise<TableDataInfo<AssetDepreciation[]>> {
  return request({ url: '/asset/depreciation/list', method: 'get', params: query })
}

/** 查询折旧批次详情（批次 + 明细） */
export function getDepreciation(id: string): Promise<AjaxResult<AssetDepreciationDetailResult>> {
  return request({ url: '/asset/depreciation/' + id, method: 'get' })
}

/** 执行月度计提（同期间幂等，返回批次号） */
export function runDepreciation(data: AssetDepreciationRunForm): Promise<AjaxResult<string>> {
  return request({ url: '/asset/depreciation/run', method: 'post', data })
}

/** 折旧试算（纯读，不写批次；结果只回前 500 行明细） */
export function previewDepreciation(
  data: AssetDepreciationPreviewForm,
): Promise<AjaxResult<AssetDepreciationPreviewResult>> {
  return request({ url: '/asset/depreciation/preview', method: 'post', data })
}

/** 人工冲销已过账批次（返回冲销批次ID） */
export function reverseDepreciation(
  id: string,
  data: AssetDepreciationReverseForm,
): Promise<AjaxResult<string>> {
  return request({ url: '/asset/depreciation/' + id + '/reverse', method: 'post', data })
}

export type { AssetDepreciation }
