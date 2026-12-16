import request from '@/utils/request'
import type { AjaxResult, TableDataInfo } from '@/types'
import type { Material, MaterialCategoryOption, MaterialOption, MaterialQueryParams } from '@/types/api/plm/material/info'

// ==================== 物料主档 ====================

/** 查询物料分页列表 */
export function listMaterial(query: MaterialQueryParams): Promise<TableDataInfo<Material[]>> {
  return request({ url: '/material/info/list', method: 'get', params: query })
}

/** 查询物料选择器选项（仅正常状态，最多 200 条，供 BOM 成品料号/子件/替代料下拉使用） */
export function listMaterialOptions(query?: MaterialQueryParams): Promise<AjaxResult<MaterialOption[]>> {
  return request({ url: '/material/info/options', method: 'get', params: query })
}

/** 查询物料分类下拉（材料类别字典 erp_material_category，value = dict_code） */
export function listMaterialCategoryOptions(): Promise<AjaxResult<MaterialCategoryOption[]>> {
  return request({ url: '/material/info/categoryOptions', method: 'get' })
}

/** 查询物料详情 */
export function getMaterial(id: string): Promise<AjaxResult<Material>> {
  return request({ url: '/material/info/' + id, method: 'get' })
}

/** 新增物料（编码由编码中心发号，前端传入无效） */
export function addMaterial(data: Material): Promise<AjaxResult> {
  return request({ url: '/material/info', method: 'post', data })
}

/** 修改物料（支持部分字段更新，编码不可变更） */
export function updateMaterial(data: Material): Promise<AjaxResult> {
  return request({ url: '/material/info', method: 'put', data })
}

/** 修改物料状态（0 正常 / 1 停用 / 2 淘汰） */
export function changeMaterialStatus(id: string, status: string): Promise<AjaxResult> {
  return request({ url: '/material/info/changeStatus', method: 'put', data: { id, status } })
}

/** 删除物料（被 BOM 作为成品料号/子件/替代料引用时后端拒绝） */
export function delMaterial(id: string | string[]): Promise<AjaxResult> {
  return request({ url: '/material/info/' + id, method: 'delete' })
}
