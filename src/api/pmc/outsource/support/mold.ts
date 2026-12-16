import request from '@/utils/request'
import type { AjaxResult, TableDataInfo } from '@/types'
import type { OsMoldTransfer, OsMoldTransferForm } from '@/types/api/pmc/outsource/support/mold'

/** 查询模具流转分页列表 */
export function listMoldTransfer(query: Record<string, any>): Promise<TableDataInfo<OsMoldTransfer[]>> {
  return request({ url: '/outsource/mold-transfers/list', method: 'get', params: query })
}

/** 模具借出（OUT） */
export function transferMold(data: OsMoldTransferForm): Promise<AjaxResult<string>> {
  return request({ url: '/outsource/mold-transfers', method: 'post', data })
}

/** 模具归还（RETURN） */
export function returnMold(id: string): Promise<AjaxResult> {
  return request({ url: `/outsource/mold-transfers/${id}/return`, method: 'post' })
}
