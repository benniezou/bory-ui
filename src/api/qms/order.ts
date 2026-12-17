import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  QmsActionCompleteDTO,
  QmsDefectEntryDTO,
  QmsInspectionOrder,
  QmsOrderConfirmDTO,
  QmsOrderDetail,
  QmsOrderQueryParams,
  QmsOrderSubmitDTO,
  QmsReinspectDTO,
  QmsResultSaveDTO
} from '@/types/api/qms'

/** 查询检验执行单分页列表 */
export function listOrder(query: QmsOrderQueryParams): Promise<TableDataInfo<QmsInspectionOrder[]>> {
  return request({ url: '/qms/order/list', method: 'get', params: query })
}

/** 查询执行单详情（含任务项/结果/缺陷） */
export function getOrder(id: string): Promise<AjaxResult<QmsOrderDetail>> {
  return request({ url: '/qms/order/' + id, method: 'get' })
}

/** 开始检验（按任务创建/复用执行单） */
export function startOrder(taskId: string): Promise<AjaxResult> {
  return request({ url: '/qms/order/start/' + taskId, method: 'post' })
}

/** 保存实测结果（整单覆盖） */
export function saveResults(data: QmsResultSaveDTO): Promise<AjaxResult> {
  return request({ url: '/qms/order/results', method: 'put', data })
}

/** 登记缺陷 */
export function addDefect(data: QmsDefectEntryDTO): Promise<AjaxResult> {
  return request({ url: '/qms/order/defect', method: 'post', data })
}

/** 提交检验 */
export function submitOrder(id: string, data: QmsOrderSubmitDTO): Promise<AjaxResult> {
  return request({ url: '/qms/order/' + id + '/submit', method: 'post', data })
}

/** 质量判定确认 */
export function confirmOrder(id: string, data: QmsOrderConfirmDTO): Promise<AjaxResult> {
  return request({ url: '/qms/order/' + id + '/confirm', method: 'post', data })
}

/** 发起复检 */
export function reinspect(data: QmsReinspectDTO): Promise<AjaxResult> {
  return request({ url: '/qms/order/reinspect', method: 'post', data })
}

/** 取消执行单 */
export function cancelOrder(id: string, reason: string): Promise<AjaxResult> {
  return request({ url: '/qms/order/' + id + '/cancel', method: 'post', params: { reason } })
}

export type { QmsActionCompleteDTO }
