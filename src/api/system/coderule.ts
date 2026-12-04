import request from '@/utils/request'
import type { CodeRuleQueryParams, SysCodeRule, AjaxResult, TableDataInfo } from '@/types'

// 查询编码规则列表
export function listCodeRule(query: CodeRuleQueryParams): Promise<TableDataInfo<SysCodeRule[]>> {
  return request({
    url: '/system/coderule/list',
    method: 'get',
    params: query
  })
}

// 查询编码规则详细
export function getCodeRule(id: string): Promise<AjaxResult<SysCodeRule>> {
  return request({
    url: '/system/coderule/' + id,
    method: 'get'
  })
}

// 新增编码规则
export function addCodeRule(data: SysCodeRule): Promise<AjaxResult> {
  return request({
    url: '/system/coderule',
    method: 'post',
    data: data
  })
}

// 修改编码规则
export function updateCodeRule(data: SysCodeRule): Promise<AjaxResult> {
  return request({
    url: '/system/coderule',
    method: 'put',
    data: data
  })
}

// 删除编码规则
export function delCodeRule(id: string | string[]): Promise<AjaxResult> {
  return request({
    url: '/system/coderule/' + id,
    method: 'delete'
  })
}
