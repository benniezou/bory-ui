import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  SourcingRecommendation,
  SourcingRequest,
  SupplierMaterial,
  SupplierMaterialQueryParams,
  SupplierPrice,
  SupplierPriceQueryParams,
  SupplierSourceRule,
} from '@/types/api/erp/purchase/sourcing/agreement'

/** 查询供货能力分页列表 */
export function listSupply(query: SupplierMaterialQueryParams): Promise<TableDataInfo<SupplierMaterial[]>> {
  return request({ url: '/purchase/supply/list', method: 'get', params: query })
}

/** 新增/修改供货能力 */
export function saveSupply(data: SupplierMaterial): Promise<AjaxResult<string>> {
  return request({ url: '/purchase/supply', method: 'post', data })
}

/** 删除供货能力（有生效价格时拒绝） */
export function delSupply(id: string | string[]): Promise<AjaxResult> {
  return request({ url: '/purchase/supply/' + id, method: 'delete' })
}

/** 查询阶梯价格分页列表 */
export function listPrice(query: SupplierPriceQueryParams): Promise<TableDataInfo<SupplierPrice[]>> {
  return request({ url: '/purchase/price/list', method: 'get', params: query })
}

/** 新增/修改阶梯价格（防重叠） */
export function savePrice(data: SupplierPrice): Promise<AjaxResult<string>> {
  return request({ url: '/purchase/price', method: 'post', data })
}

/** 删除阶梯价格 */
export function delPrice(id: string | string[]): Promise<AjaxResult> {
  return request({ url: '/purchase/price/' + id, method: 'delete' })
}

/** 查询某物料的供应商分配策略 */
export function listRules(materialId: string): Promise<AjaxResult<SupplierSourceRule[]>> {
  return request({ url: '/purchase/rule/list', method: 'get', params: { materialId } })
}

/** 保存某物料某策略组的分配策略（固定比例合计必须 100%） */
export function saveRules(data: {
  materialId: string
  allocationGroup?: string
  rules: SupplierSourceRule[]
}): Promise<AjaxResult> {
  return request({ url: '/purchase/rule', method: 'post', data })
}

/** 智能选商试算（只试算不落单） */
export function evaluateSourcing(data: SourcingRequest): Promise<AjaxResult<SourcingRecommendation[]>> {
  return request({ url: '/purchase/sourcing/evaluate', method: 'post', data })
}
