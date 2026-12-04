import request from '@/utils/request'

// ==================== 数据开发 · SQL视图 ====================

export function listSqlView(query?: any) {
  return request({ url: '/dispatch/sqldev/view/list', method: 'get', params: query })
}
export function getSqlView(id: number | string) {
  return request({ url: '/dispatch/sqldev/view/' + id, method: 'get' })
}
export function addSqlView(data: any) {
  return request({ url: '/dispatch/sqldev/view', method: 'post', data })
}
export function updateSqlView(data: any) {
  return request({ url: '/dispatch/sqldev/view', method: 'put', data })
}
export function delSqlView(ids: string) {
  return request({ url: '/dispatch/sqldev/view/' + ids, method: 'delete' })
}
/** 测试执行SQL视图 */
export function testSqlView(id: number | string, params?: any) {
  return request({ url: '/dispatch/sqldev/view/test/' + id, method: 'post', data: params || {} })
}

// ==================== 数据开发 · SQL模板 ====================

export function listSqlTemplate(query?: any) {
  return request({ url: '/dispatch/sqldev/template/list', method: 'get', params: query })
}
export function getSqlTemplate(id: number | string) {
  return request({ url: '/dispatch/sqldev/template/' + id, method: 'get' })
}
export function addSqlTemplate(data: any) {
  return request({ url: '/dispatch/sqldev/template', method: 'post', data })
}
export function updateSqlTemplate(data: any) {
  return request({ url: '/dispatch/sqldev/template', method: 'put', data })
}
export function delSqlTemplate(ids: string) {
  return request({ url: '/dispatch/sqldev/template/' + ids, method: 'delete' })
}
/** 获取所有分类 */
export function listCategories() {
  return request({ url: '/dispatch/sqldev/template/categories', method: 'get' })
}

// ==================== 数据开发 · SQL执行器 ====================

/** 获取数据源列表(name=source_code) */
export function listDataSources() {
  return request({ url: '/dispatch/sqldev/executor/dataSources', method: 'get' })
}
/** 获取数据库列表 */
export function listDatabases(sourceName: string) {
  return request({ url: '/dispatch/sqldev/executor/databases/' + sourceName, method: 'get' })
}
/** 获取表列表 */
export function listTables(sourceName: string, databaseName: string) {
  return request({ url: '/dispatch/sqldev/executor/tables', method: 'get', params: { sourceName, databaseName } })
}
/** 获取表列信息 */
export function listTableColumns(sourceName: string, databaseName: string, tableName: string) {
  return request({ url: '/dispatch/sqldev/executor/columns', method: 'get', params: { sourceName, databaseName, tableName } })
}
/** 执行SQL */
export function executeSql(data: any) {
  return request({ url: '/dispatch/sqldev/executor/execute', method: 'post', data })
}
