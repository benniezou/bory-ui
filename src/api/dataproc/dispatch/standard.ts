import request from '@/utils/request'
import type {AjaxResult, TableDataInfo} from '@/types'
import type {
    DispatchStandard,
    DispatchSourceColumn,
    DispatchSourceTable,
    SourceColumnQueryParams,
    SourceTableQueryParams,
    StandardItemQueryParams
} from '@/types/api/dataproc/dispatch/standard'

// ==================== 数据标准 · 标准项（三级树第二级） ====================

/** 查询标准项列表 */
export function listStandardItem(query: StandardItemQueryParams): Promise<TableDataInfo<DispatchStandard[]>> {
  return request({ url: '/dispatch/standard/item/list', method: 'get', params: query })
}

/** 查询标准项树（含下属表，用于左侧面板） */
export function getStandardItemTree(query?: StandardItemQueryParams): Promise<AjaxResult<DispatchStandard[]>> {
  return request({ url: '/dispatch/standard/item/tree', method: 'get', params: query })
}

/** 查询标准项详情 */
export function getStandardItem(id: number): Promise<AjaxResult<DispatchStandard>> {
  return request({ url: '/dispatch/standard/item/' + id, method: 'get' })
}

/** 新增标准项 */
export function addStandardItem(data: DispatchStandard): Promise<AjaxResult> {
  return request({ url: '/dispatch/standard/item', method: 'post', data })
}

/** 修改标准项 */
export function updateStandardItem(data: DispatchStandard): Promise<AjaxResult> {
  return request({ url: '/dispatch/standard/item', method: 'put', data })
}

/** 删除标准项 */
export function delStandardItem(ids: number | number[]): Promise<AjaxResult> {
  return request({ url: '/dispatch/standard/item/' + ids, method: 'delete' })
}

/** 同步字段：清空已登记表的旧字段并从远程重新采集 */
export function syncStandardColumns(tableId: number): Promise<AjaxResult> {
  return request({ url: '/dispatch/standard/item/syncColumns/' + tableId, method: 'post' })
}

// ==================== 数据标准 · 表登记（第三级） ====================

export function listStandardTable(query: SourceTableQueryParams): Promise<TableDataInfo<DispatchSourceTable[]>> {
  return request({ url: '/dispatch/standard/table/list', method: 'get', params: query })
}
export function getStandardTable(id: number): Promise<AjaxResult<DispatchSourceTable>> {
  return request({ url: '/dispatch/standard/table/' + id, method: 'get' })
}
export function addStandardTable(data: DispatchSourceTable): Promise<AjaxResult> {
  return request({ url: '/dispatch/standard/table', method: 'post', data })
}
export function updateStandardTable(data: DispatchSourceTable): Promise<AjaxResult> {
  return request({ url: '/dispatch/standard/table', method: 'put', data })
}
export function delStandardTable(id: number | number[]): Promise<AjaxResult> {
  return request({ url: '/dispatch/standard/table/' + id, method: 'delete' })
}

// ==================== 数据标准 · 字段登记（右侧面板） ====================

export function listStandardColumn(query: SourceColumnQueryParams): Promise<TableDataInfo<DispatchSourceColumn[]>> {
  return request({ url: '/dispatch/standard/column/list', method: 'get', params: query })
}
export function listStandardColumnByTableId(tableId: number | string): Promise<AjaxResult<DispatchSourceColumn[]>> {
  return request({ url: '/dispatch/standard/column/table/' + tableId, method: 'get' })
}
export function getStandardColumn(id: number): Promise<AjaxResult<DispatchSourceColumn>> {
  return request({ url: '/dispatch/standard/column/' + id, method: 'get' })
}
export function addStandardColumn(data: DispatchSourceColumn): Promise<AjaxResult> {
  return request({ url: '/dispatch/standard/column', method: 'post', data })
}
export function updateStandardColumn(data: DispatchSourceColumn): Promise<AjaxResult> {
  return request({ url: '/dispatch/standard/column', method: 'put', data })
}
export function delStandardColumn(id: number | number[]): Promise<AjaxResult> {
  return request({ url: '/dispatch/standard/column/' + id, method: 'delete' })
}
