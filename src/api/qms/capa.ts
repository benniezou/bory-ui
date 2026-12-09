import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  QmsCapa,
  QmsCapaActionCompleteDTO,
  QmsCapaActionDTO,
  QmsCapaCreateDTO,
  QmsCapaDetail,
  QmsCapaQueryParams,
  QmsCapaVerifyDTO
} from '@/types/api/qms'

/** 查询 CAPA 分页列表 */
export function listCapa(query: QmsCapaQueryParams): Promise<TableDataInfo<QmsCapa[]>> {
  return request({ url: '/qms/capa/list', method: 'get', params: query })
}

/** 查询 CAPA 详情（含措施与验证） */
export function getCapa(id: string): Promise<AjaxResult<QmsCapaDetail>> {
  return request({ url: '/qms/capa/' + id, method: 'get' })
}

/** 创建 CAPA */
export function addCapa(data: QmsCapaCreateDTO): Promise<AjaxResult> {
  return request({ url: '/qms/capa', method: 'post', data })
}

/** 修改 CAPA */
export function updateCapa(id: string, data: QmsCapaCreateDTO): Promise<AjaxResult> {
  return request({ url: '/qms/capa/' + id, method: 'put', data })
}

/** 根因分析 */
export function analyzeCapa(id: string, rootCauseMethod: string, rootCauseDescription: string): Promise<AjaxResult> {
  return request({ url: '/qms/capa/' + id + '/analyze', method: 'post', params: { rootCauseMethod, rootCauseDescription } })
}

/** 新增措施 */
export function addCapaAction(data: QmsCapaActionDTO): Promise<AjaxResult> {
  return request({ url: '/qms/capa/actions', method: 'post', data })
}

/** 完成措施 */
export function completeCapaAction(data: QmsCapaActionCompleteDTO): Promise<AjaxResult> {
  return request({ url: '/qms/capa/actions/complete', method: 'post', data })
}

/** 效果验证 */
export function verifyCapa(id: string, data: QmsCapaVerifyDTO): Promise<AjaxResult> {
  return request({ url: '/qms/capa/' + id + '/verify', method: 'post', data })
}

/** 取消 CAPA */
export function cancelCapa(id: string, reason: string): Promise<AjaxResult> {
  return request({ url: '/qms/capa/' + id + '/cancel', method: 'post', params: { reason } })
}
