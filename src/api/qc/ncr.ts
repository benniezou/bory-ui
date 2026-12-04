import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { QcNcr, QcNcrDisposeDTO, QcNcrQueryParams, QcNcrStats } from '@/types/api/qc/ncr'

/** 查询不合格品单分页列表 */
export function listNcr(query: QcNcrQueryParams): Promise<TableDataInfo<QcNcr[]>> {
  return request({ url: '/qc/ncr/list', method: 'get', params: query })
}

/** 查询不合格品单统计（各状态数量 + 未关闭冻结总量） */
export function getNcrStats(): Promise<AjaxResult<QcNcrStats>> {
  return request({ url: '/qc/ncr/stats', method: 'get' })
}

/** 查询不合格品单详情 */
export function getNcr(id: string): Promise<AjaxResult<QcNcr>> {
  return request({ url: '/qc/ncr/' + id, method: 'get' })
}

/** 提交评审（OPEN → REVIEWING） */
export function submitNcrReview(id: string): Promise<AjaxResult> {
  return request({ url: '/qc/ncr/' + id + '/submit-review', method: 'post' })
}

/** 审批通过（REVIEWING → DISPOSING） */
export function approveNcrReview(id: string): Promise<AjaxResult> {
  return request({ url: '/qc/ncr/' + id + '/approve', method: 'post' })
}

/** 审批驳回（REVIEWING → OPEN） */
export function rejectNcrReview(id: string): Promise<AjaxResult> {
  return request({ url: '/qc/ncr/' + id + '/reject', method: 'post' })
}

/** 处置并关闭（库存转换 + 单据关闭同事务） */
export function disposeNcr(id: string, data: QcNcrDisposeDTO): Promise<AjaxResult> {
  return request({ url: '/qc/ncr/' + id + '/dispose', method: 'post', data })
}
