import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  QmsDefectCode,
  QmsDefectQueryParams,
  QmsInspectionItem,
  QmsItemQueryParams
} from '@/types/api/qms'

/* ==================== 检验项目 ==================== */

export function listItem(query: QmsItemQueryParams): Promise<TableDataInfo<QmsInspectionItem[]>> {
  return request({ url: '/qms/item/list', method: 'get', params: query })
}

export function itemOptions(): Promise<AjaxResult<QmsInspectionItem[]>> {
  return request({ url: '/qms/item/options', method: 'get' })
}

export function getItem(id: string): Promise<AjaxResult<QmsInspectionItem>> {
  return request({ url: '/qms/item/' + id, method: 'get' })
}

export function addItem(data: QmsInspectionItem): Promise<AjaxResult> {
  return request({ url: '/qms/item', method: 'post', data })
}

export function updateItem(data: QmsInspectionItem): Promise<AjaxResult> {
  return request({ url: '/qms/item', method: 'put', data })
}

export function delItem(id: string): Promise<AjaxResult> {
  return request({ url: '/qms/item/' + id, method: 'delete' })
}

/* ==================== 缺陷代码 ==================== */

export function listDefect(query: QmsDefectQueryParams): Promise<TableDataInfo<QmsDefectCode[]>> {
  return request({ url: '/qms/defect/list', method: 'get', params: query })
}

export function defectOptions(): Promise<AjaxResult<QmsDefectCode[]>> {
  return request({ url: '/qms/defect/options', method: 'get' })
}

export function getDefect(id: string): Promise<AjaxResult<QmsDefectCode>> {
  return request({ url: '/qms/defect/' + id, method: 'get' })
}

export function addDefect(data: QmsDefectCode): Promise<AjaxResult> {
  return request({ url: '/qms/defect', method: 'post', data })
}

export function updateDefect(data: QmsDefectCode): Promise<AjaxResult> {
  return request({ url: '/qms/defect', method: 'put', data })
}

export function delDefect(id: string): Promise<AjaxResult> {
  return request({ url: '/qms/defect/' + id, method: 'delete' })
}
