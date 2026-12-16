import request from '@/utils/request'
import type {AjaxResult, TableDataInfo} from '@/types'
import type {DispatchSource, RemoteColumnInfo, RemoteTableInfo, SourceQueryParams} from '@/types/api/dataproc/dispatch/source'

// ==================== 数据管理 · 数据源 ====================

/** 查询数据源列表 */
export function listSource(query: SourceQueryParams): Promise<TableDataInfo<DispatchSource[]>> {
  return request({ url: '/dispatch/source/list', method: 'get', params: query })
}

/** 查询所有启用的数据源(不分页，用于下拉选择框) */
export function listAllSource(): Promise<AjaxResult<DispatchSource[]>> {
  return request({ url: '/dispatch/source/listAll', method: 'get' })
}

/** 查询数据源详细 */
export function getSource(id: number): Promise<AjaxResult<DispatchSource>> {
  return request({ url: '/dispatch/source/' + id, method: 'get' })
}

/** 测试数据源连接 */
export function testSourceConnection(data: DispatchSource): Promise<AjaxResult<{ success: boolean; message: string }>> {
  return request({ url: '/dispatch/source/testConnection', method: 'post', data })
}

/** 新增数据源 */
export function addSource(data: DispatchSource): Promise<AjaxResult> {
  return request({ url: '/dispatch/source', method: 'post', data })
}

/** 修改数据源 */
export function updateSource(data: DispatchSource): Promise<AjaxResult> {
  return request({ url: '/dispatch/source', method: 'put', data })
}

/** 删除数据源 */
export function delSource(id: number | number[]): Promise<AjaxResult> {
  return request({ url: '/dispatch/source/' + id, method: 'delete' })
}

// ==================== 远程数据库元数据查询 ====================

/** 查询远程数据库的数据库(库)列表 */
export function getRemoteDatabases(sourceId: number): Promise<AjaxResult<string[]>> {
  return request({ url: '/dispatch/source/remote/databases/' + sourceId, method: 'get' })
}

/** 查询远程数据库中的表列表(可按库过滤) */
export function getRemoteTables(sourceId: number, database?: string): Promise<AjaxResult<RemoteTableInfo[]>> {
  return request({ url: '/dispatch/source/remote/tables/' + sourceId, method: 'get', params: { database } })
}

/** 查询远程数据库表中的列信息 */
export function getRemoteTableColumns(sourceId: number, database: string | undefined, tableName: string): Promise<AjaxResult<RemoteColumnInfo[]>> {
  return request({ url: '/dispatch/source/remote/columns/' + sourceId, method: 'get', params: { database, tableName } })
}
