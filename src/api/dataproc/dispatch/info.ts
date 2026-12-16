import request from '@/utils/request'

// ==================== 数据调度 ====================

/** 查询调度配置列表 */
export function listDispatch(query?: any) {
  return request({ url: '/dispatch/info/list', method: 'get', params: query })
}
/** 获取调度配置详情 */
export function getDispatch(id: number | string) {
  return request({ url: '/dispatch/info/' + id, method: 'get' })
}
/** 新增调度配置 */
export function addDispatch(data: any) {
  return request({ url: '/dispatch/info', method: 'post', data })
}
/** 修改调度配置 */
export function updateDispatch(data: any) {
  return request({ url: '/dispatch/info', method: 'put', data })
}
/** 删除调度配置 */
export function delDispatch(ids: string) {
  return request({ url: '/dispatch/info/' + ids, method: 'delete' })
}
/** 立即执行一次调度(阻塞式，仅小数据量/调试用) */
export function executeDispatch(id: number | string) {
  return request({ url: '/dispatch/info/execute/' + id, method: 'post' })
}
/** 异步执行调度：立即返回 batchId，前端轮询 /progress/{batchId} */
export function executeDispatchAsync(id: number | string, forceFull = false) {
  return request({ url: '/dispatch/info/executeAsync/' + id, method: 'post', params: { forceFull } })
}
/** 查询批次实时进度 */
export function getDispatchProgress(batchId: number | string) {
  return request({ url: '/dispatch/info/progress/' + batchId, method: 'get' })
}
/** 取消正在执行的批次 */
export function cancelDispatch(batchId: number | string) {
  return request({ url: '/dispatch/info/cancel/' + batchId, method: 'post' })
}
/** 重置同步位置(增量水位)：wmValue 传空字符串表示清空，下次增量从头重跑 */
export function resetDispatchWm(id: number | string, wmValue?: string) {
  return request({ url: '/dispatch/info/resetWm/' + id, method: 'post', data: { wmValue } })
}
/** 可选的增量标记列(含类型与推荐标记) */
export function listWmColumns(id: number | string) {
  return request({ url: '/dispatch/info/wmCandidates/' + id, method: 'get' })
}
/** 失效数据源/表结构元数据缓存 */
export function clearDispatchCache() {
  return request({ url: '/dispatch/info/clearCache', method: 'post' })
}
/** 试跑调度（dry-run：只读源、只校验目标，产出执行计划，不写入） */
export function dryRunDispatch(id: number | string) {
  return request({ url: '/dispatch/info/dryRun/' + id, method: 'post' })
}
/** 预览调度转换结果 */
export function previewDispatch(data: any) {
  return request({ url: '/dispatch/info/preview', method: 'post', data })
}
/** 查询调度的运行日志 */
export function listDispatchLogs(dispatchId: number | string) {
  return request({ url: '/dispatch/info/logs/' + dispatchId, method: 'get' })
}
/** 获取可选转换规则 */
export function listTransformRules() {
  return request({ url: '/dispatch/info/transformRules', method: 'get' })
}

// ==================== 数据调度-分组树 ====================

/** 查询分组树 */
export function listDispatchGroupTree(query?: any) {
  return request({ url: '/dispatch/group/tree', method: 'get', params: query })
}
/** 查询分组列表(平铺) */
export function listDispatchGroup(query?: any) {
  return request({ url: '/dispatch/group/list', method: 'get', params: query })
}
/** 获取分组详情 */
export function getDispatchGroup(id: number | string) {
  return request({ url: '/dispatch/group/' + id, method: 'get' })
}
/** 新增分组 */
export function addDispatchGroup(data: any) {
  return request({ url: '/dispatch/group', method: 'post', data })
}
/** 修改分组 */
export function updateDispatchGroup(data: any) {
  return request({ url: '/dispatch/group', method: 'put', data })
}
/** 删除分组 */
export function delDispatchGroup(ids: string) {
  return request({ url: '/dispatch/group/' + ids, method: 'delete' })
}

// ==================== 数据调度-字段处理函数库 ====================

/** 查询函数列表 */
export function listFunction(query?: any) {
  return request({ url: '/dispatch/function/list', method: 'get', params: query })
}
/** 查询启用中的函数(下拉用) */
export function listEnabledFunction() {
  return request({ url: '/dispatch/function/enabled', method: 'get' })
}
/** 获取函数详情 */
export function getFunction(id: number | string) {
  return request({ url: '/dispatch/function/' + id, method: 'get' })
}
/** 新增函数 */
export function addFunction(data: any) {
  return request({ url: '/dispatch/function', method: 'post', data })
}
/** 修改函数 */
export function updateFunction(data: any) {
  return request({ url: '/dispatch/function', method: 'put', data })
}
/** 删除函数 */
export function delFunction(ids: string) {
  return request({ url: '/dispatch/function/' + ids, method: 'delete' })
}
