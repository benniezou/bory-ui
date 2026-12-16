import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { InventoryIssue, IssueQueryParams } from '@/types/api/erp/inv/operation/issue'

/** 出库单分页列表 */
export function listIssue(query: IssueQueryParams): Promise<TableDataInfo<InventoryIssue[]>> {
  return request({ url: '/inv/issue/list', method: 'get', params: query })
}

/** 出库单详情（含明细行） */
export function getIssue(id: string): Promise<AjaxResult<InventoryIssue>> {
  return request({ url: '/inv/issue/' + id, method: 'get' })
}

/** 新建草稿出库单（单号由编码中心发放，返回新单据ID） */
export function addIssue(data: InventoryIssue): Promise<AjaxResult<string>> {
  return request({ url: '/inv/issue', method: 'post', data })
}

/** 修改草稿出库单（明细整单替换） */
export function updateIssue(data: InventoryIssue): Promise<AjaxResult> {
  return request({ url: '/inv/issue', method: 'put', data })
}

/** 过账：扣减库存并写台账（返回写入流水条数） */
export function postIssue(id: string): Promise<AjaxResult<number>> {
  return request({ url: '/inv/issue/' + id + '/post', method: 'post' })
}

/** 作废出库单（仅草稿可作废） */
export function cancelIssue(id: string): Promise<AjaxResult> {
  return request({ url: '/inv/issue/cancel/' + id, method: 'put' })
}
