import request from '@/utils/request'
import type { AjaxResult, TableDataInfo } from '@/types'
import type { OsOutsideWarehouse, OsOutsideWarehouseForm } from '@/types/api/pmc/outsource/support/warehouse'

/** 查询外协仓映射分页列表 */
export function listOutsideWarehouse(query: Record<string, any>): Promise<TableDataInfo<OsOutsideWarehouse[]>> {
  return request({ url: '/outsource/outside-warehouses/list', method: 'get', params: query })
}

/** 新增外协仓映射 */
export function addOutsideWarehouse(data: OsOutsideWarehouseForm): Promise<AjaxResult<string>> {
  return request({ url: '/outsource/outside-warehouses', method: 'post', data })
}

/** 修改外协仓映射 */
export function updateOutsideWarehouse(id: string, data: OsOutsideWarehouseForm): Promise<AjaxResult> {
  return request({ url: `/outsource/outside-warehouses/${id}`, method: 'put', data })
}
