import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { CountQueryParams, InventoryCount } from '@/types/api/erp/inv/operation/count'

/** 盘点单分页列表 */
export function listCount(query: CountQueryParams): Promise<TableDataInfo<InventoryCount[]>> {
  return request({ url: '/inv/count/list', method: 'get', params: query })
}

/** 盘点单详情（含明细行） */
export function getCount(id: string): Promise<AjaxResult<InventoryCount>> {
  return request({ url: '/inv/count/' + id, method: 'get' })
}

/** 新建草稿盘点单：按仓库/库区快照账面余额（返回新单据ID） */
export function addCount(data: InventoryCount): Promise<AjaxResult<string>> {
  return request({ url: '/inv/count', method: 'post', data })
}

/** 录入实盘数量（仅草稿可改；只提交明细行 id + actualQty + counterName） */
export function updateCount(data: InventoryCount): Promise<AjaxResult> {
  return request({ url: '/inv/count', method: 'put', data })
}

/** 过账：按差异写盘盈/盘亏流水（返回写入流水条数） */
export function postCount(id: string): Promise<AjaxResult<number>> {
  return request({ url: '/inv/count/' + id + '/post', method: 'post' })
}

/** 作废盘点单（仅草稿可作废） */
export function cancelCount(id: string): Promise<AjaxResult> {
  return request({ url: '/inv/count/cancel/' + id, method: 'put' })
}
