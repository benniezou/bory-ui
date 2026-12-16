import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  InventoryReservation,
  ReservationQueryParams,
  ReserveCommand
} from '@/types/api/erp/inv/stock/reservation'

/** 预占分页列表（单号/来源单号/物料/仓库/余额行/状态过滤） */
export function listReservation(query: ReservationQueryParams): Promise<TableDataInfo<InventoryReservation[]>> {
  return request({ url: '/inv/reservation/list', method: 'get', params: query })
}

/** 建立预占（单号由编码中心发放，返回预占记录） */
export function addReservation(data: ReserveCommand): Promise<AjaxResult<InventoryReservation>> {
  return request({ url: '/inv/reservation', method: 'post', data })
}

/** 释放预占：退还可预占数量 */
export function releaseReservation(id: string): Promise<AjaxResult> {
  return request({ url: '/inv/reservation/release/' + id, method: 'put' })
}
