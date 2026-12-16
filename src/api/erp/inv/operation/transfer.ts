import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { InventoryTransfer, TransferQueryParams } from '@/types/api/erp/inv/operation/transfer'

/** 调拨单分页列表 */
export function listTransfer(query: TransferQueryParams): Promise<TableDataInfo<InventoryTransfer[]>> {
  return request({ url: '/inv/transfer/list', method: 'get', params: query })
}

/** 调拨单详情（含明细行） */
export function getTransfer(id: string): Promise<AjaxResult<InventoryTransfer>> {
  return request({ url: '/inv/transfer/' + id, method: 'get' })
}

/** 新建草稿调拨单（单号由编码中心发放，返回新单据ID） */
export function addTransfer(data: InventoryTransfer): Promise<AjaxResult<string>> {
  return request({ url: '/inv/transfer', method: 'post', data })
}

/** 修改草稿调拨单（明细整单替换；后端复用 add 权限） */
export function updateTransfer(data: InventoryTransfer): Promise<AjaxResult> {
  return request({ url: '/inv/transfer', method: 'put', data })
}

/** 过账：同事务写调出/调入流水（返回写入流水条数） */
export function postTransfer(id: string): Promise<AjaxResult<number>> {
  return request({ url: '/inv/transfer/' + id + '/post', method: 'post' })
}

/** 作废调拨单（仅草稿可作废） */
export function cancelTransfer(id: string): Promise<AjaxResult> {
  return request({ url: '/inv/transfer/cancel/' + id, method: 'put' })
}
