import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  DefectCode,
  DefectQueryParams,
  QualityInspectionItem,
  ItemQueryParams
} from '@/types/api/qms'

/* ==================== 检验项目 ==================== */

export function listItem(query: ItemQueryParams): Promise<TableDataInfo<QualityInspectionItem[]>> {
  return request({ url: '/qms/item/list', method: 'get', params: query })
}

export function itemOptions(): Promise<AjaxResult<QualityInspectionItem[]>> {
  return request({ url: '/qms/item/options', method: 'get' })
}

export function getItem(id: string): Promise<AjaxResult<QualityInspectionItem>> {
  return request({ url: '/qms/item/' + id, method: 'get' })
}

export function addItem(data: QualityInspectionItem): Promise<AjaxResult> {
  return request({ url: '/qms/item', method: 'post', data })
}

export function updateItem(data: QualityInspectionItem): Promise<AjaxResult> {
  return request({ url: '/qms/item', method: 'put', data })
}

export function delItem(id: string): Promise<AjaxResult> {
  return request({ url: '/qms/item/' + id, method: 'delete' })
}

/* ==================== 缺陷代码 ==================== */

export function listDefect(query: DefectQueryParams): Promise<TableDataInfo<DefectCode[]>> {
  return request({ url: '/qms/defect/list', method: 'get', params: query })
}

export function defectOptions(): Promise<AjaxResult<DefectCode[]>> {
  return request({ url: '/qms/defect/options', method: 'get' })
}

export function getDefect(id: string): Promise<AjaxResult<DefectCode>> {
  return request({ url: '/qms/defect/' + id, method: 'get' })
}

export function addDefect(data: DefectCode): Promise<AjaxResult> {
  return request({ url: '/qms/defect', method: 'post', data })
}

export function updateDefect(data: DefectCode): Promise<AjaxResult> {
  return request({ url: '/qms/defect', method: 'put', data })
}

export function delDefect(id: string): Promise<AjaxResult> {
  return request({ url: '/qms/defect/' + id, method: 'delete' })
}
