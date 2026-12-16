import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  Agreement,
  AgreementChange,
  AgreementQueryParams,
} from '@/types/api/erp/purchase/sourcing/agreement'

/** 查询厂商合约分页列表 */
export function listAgreement(query: AgreementQueryParams): Promise<TableDataInfo<Agreement[]>> {
  return request({ url: '/purchase/agreement/list', method: 'get', params: query })
}

/** 查询厂商合约详情（含物料范围与变更记录） */
export function getAgreement(id: string): Promise<AjaxResult<Agreement>> {
  return request({ url: '/purchase/agreement/' + id, method: 'get' })
}

/** 新增厂商合约（草稿态，返回合约ID） */
export function addAgreement(data: Agreement): Promise<AjaxResult<string>> {
  return request({ url: '/purchase/agreement', method: 'post', data })
}

/** 修改厂商合约（仅草稿/待审核） */
export function updateAgreement(data: Agreement): Promise<AjaxResult> {
  return request({ url: '/purchase/agreement', method: 'put', data })
}

/** 删除厂商合约（仅草稿） */
export function delAgreement(id: string | string[]): Promise<AjaxResult> {
  return request({ url: '/purchase/agreement/' + id, method: 'delete' })
}

/** 合约状态流转：submit/approve/reject/activate/pause/resume/terminate */
export function changeAgreementStatus(id: string, action: string, reason?: string): Promise<AjaxResult> {
  return request({
    url: `/purchase/agreement/${id}/status`,
    method: 'put',
    params: { action, reason },
  })
}

/** 查询合约变更记录 */
export function listAgreementChanges(id: string): Promise<AjaxResult<AgreementChange[]>> {
  return request({ url: `/purchase/agreement/${id}/changes`, method: 'get' })
}
