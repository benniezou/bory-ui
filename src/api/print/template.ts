import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { PrintTemplate, PrintTemplateQueryParams } from '@/types/api/print/template'

/** 查询打印模板分页列表 */
export function listTemplate(query: PrintTemplateQueryParams): Promise<TableDataInfo<PrintTemplate[]>> {
  return request({ url: '/print/template/list', method: 'get', params: query })
}

/** 查询模板详情 */
export function getTemplate(id: string): Promise<AjaxResult<PrintTemplate>> {
  return request({ url: '/print/template/' + id, method: 'get' })
}

/** 查询当前生效（已批准）的模板 */
export function getActiveTemplate(templateCode: string): Promise<AjaxResult<PrintTemplate>> {
  return request({ url: '/print/template/active/' + templateCode, method: 'get' })
}

/** 新增模板草稿 */
export function addTemplate(data: PrintTemplate): Promise<AjaxResult> {
  return request({ url: '/print/template', method: 'post', data })
}

/** 修改模板草稿 */
export function updateTemplate(data: PrintTemplate): Promise<AjaxResult> {
  return request({ url: '/print/template', method: 'put', data })
}

/** 删除模板草稿 */
export function delTemplate(id: string | string[]): Promise<AjaxResult> {
  return request({ url: '/print/template/' + id, method: 'delete' })
}

/** 批准草稿（同编码旧批准版自动作废） */
export function approveTemplate(id: string): Promise<AjaxResult> {
  return request({ url: '/print/template/approve/' + id, method: 'put' })
}

/** 以指定版本为底稿复制新草稿 */
export function copyTemplateVersion(id: string): Promise<AjaxResult<PrintTemplate>> {
  return request({ url: '/print/template/copy/' + id, method: 'post' })
}
