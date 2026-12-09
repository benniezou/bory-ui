import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  PmcDemand,
  PmcDemandImportParams,
  PmcDemandImportResult,
  PmcDemandQueryParams,
  PmcDemandSaveParams,
  PmcProjectOption,
  PmcSalesLineQuery,
  PmcSalesOrderLine,
} from '@/types/api/pmc/demand'

/** 需求单分页：单号模糊，来源/状态/优先级精确，需求交期区间；带明细行数与数量合计 */
export function listDemand(query: PmcDemandQueryParams): Promise<TableDataInfo<PmcDemand[]>> {
  return request({ url: '/pmc/demand/list', method: 'get', params: query })
}

/** 需求单详情（头 + 明细行） */
export function getDemand(id: string): Promise<AjaxResult<PmcDemand>> {
  return request({ url: '/pmc/demand/' + id, method: 'get' })
}

/** 新建需求单（PROJECT/MANUAL/FORECAST，销售来源走导入）；返回新单ID */
export function addDemand(data: PmcDemandSaveParams): Promise<AjaxResult<string>> {
  return request({ url: '/pmc/demand', method: 'post', data })
}

/** 修改需求单（仅 DRAFT/OPEN；SALES_ORDER 来源只改头字段） */
export function updateDemand(data: PmcDemandSaveParams): Promise<AjaxResult> {
  return request({ url: '/pmc/demand', method: 'put', data })
}

/** 提交待计划：DRAFT→OPEN */
export function submitDemand(id: string): Promise<AjaxResult> {
  return request({ url: '/pmc/demand/' + id + '/submit', method: 'put' })
}

/** 关闭需求单：头行置 CLOSED；明细行已被 MPS 分配则后端拒绝 */
export function closeDemand(id: string): Promise<AjaxResult> {
  return request({ url: '/pmc/demand/' + id + '/close', method: 'put' })
}

/** 删除需求单（逻辑删）：仅 DRAFT，且行未被计划引用 */
export function delDemand(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/pmc/demand/' + ids, method: 'delete' })
}

/** 可导入的销售订单行分页（已审核/部分发货订单、行未关闭、净待交付量>0） */
export function listImportableSalesLines(
  query: PmcSalesLineQuery
): Promise<TableDataInfo<PmcSalesOrderLine[]>> {
  return request({ url: '/pmc/demand/sales-lines', method: 'get', params: query })
}

/** 项目下拉（新建 PROJECT 来源需求单时使用） */
export function listProjects(keyword?: string): Promise<AjaxResult<PmcProjectOption[]>> {
  return request({ url: '/pmc/demand/projects', method: 'get', params: { keyword } })
}

/** 从销售订单导入：一张销售订单生成一张 DRAFT 需求单；返回 新增单据数/新增行数/跳过行数 */
export function importFromSalesLines(
  data: PmcDemandImportParams
): Promise<AjaxResult<PmcDemandImportResult>> {
  return request({ url: '/pmc/demand/import', method: 'post', data })
}
