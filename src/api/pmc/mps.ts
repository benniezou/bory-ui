import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { PmcMpsCalcResult, PmcMpsLine, PmcMpsLineSave, PmcMpsPlan, PmcMpsPlanQueryParams } from '@/types/api/pmc/mps'

/** 计划分页列表（计划号/名称模糊，状态精确），带行数与净需求合计 */
export function listMpsPlan(query: PmcMpsPlanQueryParams): Promise<TableDataInfo<PmcMpsPlan[]>> {
  return request({ url: '/pmc/mps/list', method: 'get', params: query })
}

/** 计划详情（含行汇总） */
export function getMpsPlan(id: string): Promise<AjaxResult<PmcMpsPlan>> {
  return request({ url: '/pmc/mps/' + id, method: 'get' })
}

/** 新建计划：计划号由编码中心发号，状态恒为 DRAFT */
export function addMpsPlan(data: PmcMpsPlan): Promise<AjaxResult<PmcMpsPlan>> {
  return request({ url: '/pmc/mps', method: 'post', data })
}

/** 修改计划：仅 DRAFT，改名称/期间类型/展望期/备注；改期间口径后须重算 */
export function updateMpsPlan(data: PmcMpsPlan): Promise<AjaxResult> {
  return request({ url: '/pmc/mps', method: 'put', data })
}

/** 删除计划：仅 DRAFT 且无已排程/已建单行，连带清理明细行与 pegging 关系 */
export function delMpsPlan(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/pmc/mps/' + ids, method: 'delete' })
}

/** 净需求运算：按期间切桶、扣共享供应池、写 pegging 关系（重算幂等） */
export function calcMpsPlan(id: string): Promise<AjaxResult<PmcMpsCalcResult>> {
  return request({ url: '/pmc/mps/' + id + '/calc', method: 'post' })
}

/** 计划明细行（含每行 pegging 的需求单号） */
export function listMpsLines(id: string): Promise<AjaxResult<PmcMpsLine[]>> {
  return request({ url: '/pmc/mps/' + id + '/lines', method: 'get' })
}

/** 改行：仅 DRAFT 行，允许改计划生产数量（≥ 0）与备注 */
export function updateMpsLine(data: PmcMpsLineSave): Promise<AjaxResult> {
  return request({ url: '/pmc/mps/line', method: 'put', data })
}

/** 审核：计划与行 DRAFT → APPROVED，要求至少一行计划数量 > 0 */
export function approveMpsPlan(id: string): Promise<AjaxResult> {
  return request({ url: '/pmc/mps/' + id + '/approve', method: 'put' })
}
