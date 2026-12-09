import type { AjaxResult, TableDataInfo } from '@/types'
import type {
  FmGlVoucherTemplate,
  FmGlVoucherTemplateQuery,
  VoucherTemplateSaveRequest
} from '@/types/api/fms/gl'
import request from '@/utils/request'

export function listTemplate(query: FmGlVoucherTemplateQuery): Promise<TableDataInfo<FmGlVoucherTemplate[]>> {
  return request({ url: '/fms/gl/template/list', method: 'get', params: query })
}

export function getTemplate(id: string): Promise<AjaxResult<FmGlVoucherTemplate>> {
  return request({ url: '/fms/gl/template/' + id, method: 'get' })
}

export function addTemplate(data: VoucherTemplateSaveRequest): Promise<AjaxResult<string>> {
  return request({ url: '/fms/gl/template', method: 'post', data })
}

export function updateTemplate(data: VoucherTemplateSaveRequest): Promise<AjaxResult> {
  return request({ url: '/fms/gl/template', method: 'put', data })
}

export function delTemplate(id: string): Promise<AjaxResult> {
  return request({ url: '/fms/gl/template/' + id, method: 'delete' })
}
