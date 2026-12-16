import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { InventoryBalance, InventoryLot, InventoryTransaction, StockDetail, StockQueryParams } from '@/types/api/erp/inv/stock/stock'

/** 即时库存分页（物料/仓库/库区/库位/批次/状态多维过滤） */
export function pageStock(query: StockQueryParams): Promise<TableDataInfo<InventoryBalance[]>> {
  return request({ url: '/inv/stock/page', method: 'get', params: query })
}

/** 库存详情：余额 + 批次档案 + 流水 */
export function getStockDetail(id: string): Promise<AjaxResult<StockDetail>> {
  return request({ url: '/inv/stock/' + id, method: 'get' })
}

/** 某余额行的库存流水（最近 200 条） */
export function listStockTransactions(id: string): Promise<AjaxResult<InventoryTransaction[]>> {
  return request({ url: '/inv/stock/' + id + '/transactions', method: 'get' })
}

/** 批次下拉选项（可按物料过滤） */
export function listLotOptions(params?: { materialId?: string; lotNo?: string }): Promise<AjaxResult<InventoryLot[]>> {
  return request({ url: '/inv/lot/options', method: 'get', params })
}
