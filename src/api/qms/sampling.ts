import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  QmsSamplingDetail,
  QmsSamplingPlan,
  QmsSamplingPreview,
  QmsSamplingQueryParams,
  QmsSamplingSaveDTO
} from '@/types/api/qms'

/** 查询抽样方案分页列表 */
export function listSampling(query: QmsSamplingQueryParams): Promise<TableDataInfo<QmsSamplingPlan[]>> {
  return request({ url: '/qms/sampling/list', method: 'get', params: query })
}

/** 已发布方案下拉 */
export function publishedSampling(): Promise<AjaxResult<QmsSamplingPlan[]>> {
  return request({ url: '/qms/sampling/published', method: 'get' })
}

/** 方案详情（含规则集） */
export function getSampling(id: string): Promise<AjaxResult<QmsSamplingDetail>> {
  return request({ url: '/qms/sampling/' + id, method: 'get' })
}

/** 新建方案（主表 + 规则） */
export function addSampling(data: QmsSamplingSaveDTO): Promise<AjaxResult> {
  return request({ url: '/qms/sampling', method: 'post', data })
}

/** 修改方案（草稿可改） */
export function updateSampling(id: string, data: QmsSamplingSaveDTO): Promise<AjaxResult> {
  return request({ url: '/qms/sampling/' + id, method: 'put', data })
}

/** 删除方案 */
export function delSampling(id: string): Promise<AjaxResult> {
  return request({ url: '/qms/sampling/' + id, method: 'delete' })
}

/** 发布方案 */
export function publishSampling(id: string): Promise<AjaxResult> {
  return request({ url: '/qms/sampling/' + id + '/publish', method: 'post' })
}

/** 停用方案 */
export function obsoleteSampling(id: string): Promise<AjaxResult> {
  return request({ url: '/qms/sampling/' + id + '/obsolete', method: 'post' })
}

/** 基于旧版本创建新版本 */
export function newSamplingVersion(id: string): Promise<AjaxResult> {
  return request({ url: '/qms/sampling/' + id + '/new-version', method: 'post' })
}

/** 按批量试算样本数 */
export function previewSampling(id: string, lotQty: number): Promise<AjaxResult<QmsSamplingPreview>> {
  return request({ url: '/qms/sampling/' + id + '/preview', method: 'get', params: { lotQty } })
}
