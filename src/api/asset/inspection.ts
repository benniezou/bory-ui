import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  AssetInspectionDetail,
  AssetInspectionExecuteForm,
  AssetInspectionRecord,
  AssetInspectionRecordQuery,
  AssetInspectionTemplate,
  AssetInspectionTemplateForm,
  AssetInspectionTemplateQuery,
} from '@/types/api/asset/inspection'

/** 查询点检模板分页 */
export function listTemplate(query: AssetInspectionTemplateQuery): Promise<TableDataInfo<AssetInspectionTemplate[]>> {
  return request({ url: '/asset/inspect-template/list', method: 'get', params: query })
}

/** 查询点检模板详情（含检查项明细） */
export function getTemplate(id: string): Promise<AjaxResult<AssetInspectionTemplate>> {
  return request({ url: '/asset/inspect-template/' + id, method: 'get' })
}

/** 新建点检模板（明细整单提交，返回模板ID） */
export function addTemplate(data: AssetInspectionTemplateForm): Promise<AjaxResult<string>> {
  return request({ url: '/asset/inspect-template', method: 'post', data })
}

/** 修改点检模板（明细整单替换） */
export function updateTemplate(data: AssetInspectionTemplateForm): Promise<AjaxResult> {
  return request({ url: '/asset/inspect-template', method: 'put', data })
}

/** 删除点检模板（已被记录引用时服务端拒绝） */
export function delTemplate(id: string): Promise<AjaxResult> {
  return request({ url: '/asset/inspect-template/' + id, method: 'delete' })
}

/** 查询点检记录分页 */
export function listRecord(query: AssetInspectionRecordQuery): Promise<TableDataInfo<AssetInspectionRecord[]>> {
  return request({ url: '/asset/inspect-record/list', method: 'get', params: query })
}

/** 查询点检记录详情（主记录 + 逐项结论） */
export function getRecord(id: string): Promise<AjaxResult<AssetInspectionDetail>> {
  return request({ url: '/asset/inspect-record/' + id, method: 'get' })
}

/** 执行点检（异常项自动生成维修单，返回点检记录ID） */
export function addRecord(data: AssetInspectionExecuteForm): Promise<AjaxResult<string>> {
  return request({ url: '/asset/inspect-record', method: 'post', data })
}

export type { AssetInspectionTemplate, AssetInspectionRecord }
