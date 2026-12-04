import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { QcBaseline, QcBaselineQueryParams, QcBaselineSaveDTO } from '@/types/api/qc/baseline'

/** 查询检验标准分页列表 */
export function listBaseline(query: QcBaselineQueryParams): Promise<TableDataInfo<QcBaseline[]>> {
  return request({ url: '/qc/baseline/list', method: 'get', params: query })
}

/** 查询检验标准详情（含检验项目明细） */
export function getBaseline(id: string): Promise<AjaxResult<QcBaseline>> {
  return request({ url: '/qc/baseline/' + id, method: 'get' })
}

/** 新建检验标准（项目明细整单提交，返回基线ID） */
export function addBaseline(data: QcBaselineSaveDTO): Promise<AjaxResult<string>> {
  return request({ url: '/qc/baseline', method: 'post', data })
}

/** 修改检验标准（项目明细整单替换） */
export function updateBaseline(data: QcBaselineSaveDTO): Promise<AjaxResult> {
  return request({ url: '/qc/baseline', method: 'put', data })
}

/** 逻辑删除检验标准及其项目明细 */
export function delBaseline(id: string): Promise<AjaxResult> {
  return request({ url: '/qc/baseline/' + id, method: 'delete' })
}
