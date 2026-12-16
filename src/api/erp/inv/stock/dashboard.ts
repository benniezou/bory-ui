import type { AjaxResult } from '@/types'
import request from '@/utils/request'
import type { DashboardSummary, DashboardTodo } from '@/types/api/erp/inv/stock/dashboard'

/** 库存工作台汇总：SKU 数、在库/可用/待检数量、待办与预警计数、最近流水 */
export function getDashboardSummary(): Promise<AjaxResult<DashboardSummary>> {
  return request({ url: '/inv/dashboard/summary', method: 'get' })
}

/** 库存工作台待办：未过账入库单（最多 10 条） */
export function getDashboardTodo(): Promise<AjaxResult<DashboardTodo[]>> {
  return request({ url: '/inv/dashboard/todo', method: 'get' })
}
