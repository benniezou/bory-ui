import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  ActionCompleteDTO,
  DispositionApproveDTO,
  DispositionCreateDTO,
  NcrCreateDTO,
  NcrDetail,
  NcrQueryParams,
  Nonconformance
} from '@/types/api/qms'

/** 查询不合格品单分页列表 */
export function listNcr(query: NcrQueryParams): Promise<TableDataInfo<Nonconformance[]>> {
  return request({ url: '/qms/ncr/list', method: 'get', params: query })
}

/** 查询不合格品单详情（含处置/执行/冻结） */
export function getNcr(id: string): Promise<AjaxResult<NcrDetail>> {
  return request({ url: '/qms/ncr/' + id, method: 'get' })
}

/** 手工登记不合格单 */
export function addNcr(data: NcrCreateDTO): Promise<AjaxResult> {
  return request({ url: '/qms/ncr', method: 'post', data })
}

/** 提交处置决定 */
export function addDisposition(id: string, data: DispositionCreateDTO): Promise<AjaxResult> {
  return request({ url: '/qms/ncr/' + id + '/dispositions', method: 'post', data })
}

/** 审批处置决定 */
export function approveDisposition(data: DispositionApproveDTO): Promise<AjaxResult> {
  return request({ url: '/qms/ncr/dispositions/approve', method: 'post', data })
}

/** 为处置决定创建执行单 */
export function addDispositionAction(dispositionId: string): Promise<AjaxResult> {
  return request({ url: '/qms/ncr/dispositions/' + dispositionId + '/actions', method: 'post' })
}

/** 完成处置执行 */
export function completeAction(data: ActionCompleteDTO): Promise<AjaxResult> {
  return request({ url: '/qms/ncr/actions/complete', method: 'post', data })
}

/** 关闭不合格单 */
export function closeNcr(id: string): Promise<AjaxResult> {
  return request({ url: '/qms/ncr/' + id + '/close', method: 'post' })
}

/** 取消不合格单 */
export function cancelNcr(id: string, reason: string): Promise<AjaxResult> {
  return request({ url: '/qms/ncr/' + id + '/cancel', method: 'post', params: { reason } })
}
