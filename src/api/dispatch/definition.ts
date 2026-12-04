import request from '@/utils/request'
import type { AjaxResult, TableDataInfo, DefinitionQueryParams, Definition } from '@/types'

// 查询接口定义列表
export function listDefinition(query: DefinitionQueryParams): Promise<TableDataInfo<Definition[]>> {
  return request({
    url: '/auth/api/definition/list',
    method: 'get',
    params: query
  })
}

// 查询接口定义详细
export function getDefinition(id: number | string): Promise<AjaxResult<Definition>> {
  return request({
    url: '/auth/api/definition/' + id,
    method: 'get'
  })
}

// 新增接口定义
export function addDefinition(data: Definition): Promise<AjaxResult> {
  return request({
    url: '/auth/api/definition',
    method: 'post',
    data: data
  })
}

// 修改接口定义
export function updateDefinition(data: Definition): Promise<AjaxResult> {
  return request({
    url: '/auth/api/definition',
    method: 'put',
    data: data
  })
}

// 删除接口定义
export function delDefinition(id: number | string | Array<number | string>): Promise<AjaxResult> {
  return request({
    url: '/auth/api/definition/' + id,
    method: 'delete'
  })
}


