import type { AjaxResult } from '@/types'
import request from '@/utils/request'
import type { MoldTypeConfig, MoldTypeOption } from '@/types/api/mes/tooling/mold/config'

/** 查询模具类型配置列表（含停用行，按排序号升序） */
export function listMoldTypeConfig(): Promise<AjaxResult<MoldTypeConfig[]>> {
  return request({ url: '/tooling/config/type/list', method: 'get' })
}

/** 修改模具类型配置（仅寿命方式、三级阈值、启用状态、排序与备注） */
export function updateMoldTypeConfig(data: MoldTypeConfig): Promise<AjaxResult> {
  return request({ url: '/tooling/config/type', method: 'put', data })
}

/** 查询启用中的模具类型下拉选项（allowedLifeMethods 为数组） */
export function listMoldTypeOptions(): Promise<AjaxResult<MoldTypeOption[]>> {
  return request({ url: '/tooling/mold/type-options', method: 'get' })
}
