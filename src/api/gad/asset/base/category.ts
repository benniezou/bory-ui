import type { AjaxResult } from '@/types'
import request from '@/utils/request'
import type {
  AssetCategoryDetail,
  AssetCategoryDepreciation,
  AssetCategoryForm,
  AssetCategoryMoveForm,
  AssetCategoryNode,
  AssetCategoryQuery,
  AssetCategorySeedResult,
  AssetCategoryStatusForm,
  AssetCategoryUsage,
  AssetDepreciationPolicy,
} from '@/types/api/gad/asset/base/category'

/** 查询资产分类树（管理端，含停用节点） */
export function getCategoryTree(query?: AssetCategoryQuery): Promise<AjaxResult<AssetCategoryNode[]>> {
  return request({ url: '/asset/category/tree', method: 'get', params: query })
}

/** 查询可选末级分类树（资产建档/台账筛选使用，仅启用节点） */
export function listLeafCategories(): Promise<AjaxResult<AssetCategoryNode[]>> {
  return request({ url: '/asset/category/leaf', method: 'get' })
}

/** 查询分类详情（分类信息 + 引用数量 + 默认折旧规则） */
export function getCategory(id: string): Promise<AjaxResult<AssetCategoryDetail>> {
  return request({ url: '/asset/category/' + id, method: 'get' })
}

/** 查询分类使用情况（引用数量 + 资产摘要） */
export function getCategoryUsage(id: string): Promise<AjaxResult<AssetCategoryUsage>> {
  return request({ url: '/asset/category/usage/' + id, method: 'get' })
}

/** 新增分类（返回雪花ID） */
export function addCategory(data: AssetCategoryForm): Promise<AjaxResult<string>> {
  return request({ url: '/asset/category', method: 'post', data })
}

/** 修改分类（被资产引用后编码不可改；上级变更请走移动接口） */
export function updateCategory(data: AssetCategoryForm): Promise<AjaxResult> {
  return request({ url: '/asset/category', method: 'put', data })
}

/** 移动分类节点（重算子树层级与路径） */
export function moveCategory(data: AssetCategoryMoveForm): Promise<AjaxResult> {
  return request({ url: '/asset/category/move', method: 'put', data })
}

/** 启用/停用分类 */
export function changeCategoryStatus(data: AssetCategoryStatusForm): Promise<AjaxResult> {
  return request({ url: '/asset/category/status', method: 'put', data })
}

/** 逻辑删除分类（有子分类或已被资产引用时拒绝） */
export function delCategory(id: string): Promise<AjaxResult> {
  return request({ url: '/asset/category/' + id, method: 'delete' })
}

/** 查询分类默认折旧规则（资产建档带出默认值） */
export function getCategoryDepreciation(id: string): Promise<AjaxResult<AssetCategoryDepreciation>> {
  return request({ url: '/asset/category/' + id + '/depreciation', method: 'get' })
}

/** 保存分类默认折旧规则（仅末级分类，只影响之后建档的资产） */
export function saveCategoryDepreciation(data: AssetCategoryDepreciation): Promise<AjaxResult> {
  return request({ url: '/asset/category/depreciation', method: 'put', data })
}

/** 初始化固定资产分类模板（幂等，仅超级管理员） */
export function seedCategories(): Promise<AjaxResult<AssetCategorySeedResult>> {
  return request({ url: '/asset/category/seed', method: 'post' })
}

/** 导入国标细类分类字典（510 条 + 默认折旧参数，幂等，仅超级管理员） */
export function importNationalCategories(): Promise<AjaxResult<AssetCategorySeedResult>> {
  return request({ url: '/asset/category/import-national', method: 'post' })
}

/** 查询固定资产折旧口径（税法口径参考表，分类页面底部展示） */
export function getDepreciationPolicy(): Promise<AjaxResult<AssetDepreciationPolicy>> {
  return request({ url: '/asset/category/depreciation-policy', method: 'get' })
}
