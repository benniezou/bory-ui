import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  InspectionItem,
  InspectionItemQuery,
  InspectionRecord,
  InspectionRecordBundle,
  InspectionRecordForm,
  InspectionRecordQuery,
  InspectionTemplate,
  InspectionTemplateForm,
  InspectionTemplateQuery,
} from '@/types/api/gad/eam/inspection/inspection'

/** 查询点检模板分页 */
export function listTemplate(query: InspectionTemplateQuery): Promise<TableDataInfo<InspectionTemplate>> {
  return request({ url: '/eam/inspection/template/list', method: 'get', params: query })
}

/** 查询点检模板详情（含明细） */
export function getTemplate(id: string): Promise<AjaxResult<InspectionTemplateForm>> {
  return request({ url: '/eam/inspection/template/' + id, method: 'get' })
}

/** 新建点检模板（明细整单提交） */
export function addTemplate(data: InspectionTemplateForm): Promise<AjaxResult<string>> {
  return request({ url: '/eam/inspection/template', method: 'post', data })
}

/** 修改点检模板（明细整单替换） */
export function updateTemplate(data: InspectionTemplateForm): Promise<AjaxResult> {
  return request({ url: '/eam/inspection/template', method: 'put', data })
}

/** 删除点检模板 */
export function delTemplate(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/eam/inspection/template/' + ids, method: 'delete' })
}

/** 查询检查项库分页 */
export function listItem(query: InspectionItemQuery): Promise<TableDataInfo<InspectionItem>> {
  return request({ url: '/eam/inspection/item/list', method: 'get', params: query })
}

/** 查询检查项详情 */
export function getItem(id: string): Promise<AjaxResult<InspectionItem>> {
  return request({ url: '/eam/inspection/item/' + id, method: 'get' })
}

/** 新建检查项（返回检查项ID） */
export function addItem(data: InspectionItem): Promise<AjaxResult<string>> {
  return request({ url: '/eam/inspection/item', method: 'post', data })
}

/** 修改检查项 */
export function updateItem(data: InspectionItem): Promise<AjaxResult> {
  return request({ url: '/eam/inspection/item', method: 'put', data })
}

/** 删除检查项 */
export function delItem(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/eam/inspection/item/' + ids, method: 'delete' })
}

/** 查询点检记录分页 */
export function listRecord(query: InspectionRecordQuery): Promise<TableDataInfo<InspectionRecord>> {
  return request({ url: '/eam/inspection/record/list', method: 'get', params: query })
}

/** 查询点检记录详情（主记录 + 逐项结论） */
export function getRecord(id: string): Promise<AjaxResult<InspectionRecordBundle>> {
  return request({ url: '/eam/inspection/record/' + id, method: 'get' })
}

/** 执行点检（异常项自动生成维修单，返回记录ID） */
export function addRecord(data: InspectionRecordForm): Promise<AjaxResult<string>> {
  return request({ url: '/eam/inspection/record', method: 'post', data })
}

/** 修改点检记录 */
export function updateRecord(data: InspectionRecordForm): Promise<AjaxResult> {
  return request({ url: '/eam/inspection/record', method: 'put', data })
}

/** 删除点检记录 */
export function delRecord(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/eam/inspection/record/' + ids, method: 'delete' })
}
