import request from '@/utils/request'
import type { AjaxResult, TableDataInfo } from '@/types'
import type { Supplier, SupplierQueryParams } from '@/types/api/erp/supplier/info'

// ==================== 供应商主档 ====================

/** 查询供应商分页列表 */
export function listSupplier(query: SupplierQueryParams): Promise<TableDataInfo<Supplier[]>> {
  return request({ url: '/supplier/info/list', method: 'get', params: query })
}

/** 查询供应商选择器选项（仅启用，最多 200 条） */
export function listSupplierOptions(): Promise<AjaxResult<Supplier[]>> {
  return request({ url: '/supplier/info/options', method: 'get' })
}

/** 查询供应商详情（含联系人、银行账户，账号只出末四位） */
export function getSupplier(id: string): Promise<AjaxResult<Supplier>> {
  return request({ url: '/supplier/info/' + id, method: 'get' })
}

/** 新增供应商（编码由编码中心发号） */
export function addSupplier(data: Supplier): Promise<AjaxResult> {
  return request({ url: '/supplier/info', method: 'post', data })
}

/** 修改供应商（支持部分字段更新） */
export function updateSupplier(data: Supplier): Promise<AjaxResult> {
  return request({ url: '/supplier/info', method: 'put', data })
}

/** 修改供应商状态（0 启用，1 停用） */
export function changeSupplierStatus(id: string, status: string): Promise<AjaxResult> {
  return request({ url: '/supplier/info/changeStatus', method: 'put', data: { id, status } })
}

/** 删除供应商（级联软删联系人、银行账户） */
export function delSupplier(id: string | string[]): Promise<AjaxResult> {
  return request({ url: '/supplier/info/' + id, method: 'delete' })
}