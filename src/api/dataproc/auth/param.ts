import request from '@/utils/request'
import type { AjaxResult, TableDataInfo, ApiParamQueryParams, ApiParam } from '@/types'

// 查询接口参数列表
export function listParam(query: ApiParamQueryParams): Promise<TableDataInfo<ApiParam[]>> {
  return request({
    url: '/auth/api/param/list',
    method: 'get',
    params: query
  })
}

// 查询接口参数详细
export function getParam(id: number | string): Promise<AjaxResult<ApiParam>> {
  return request({
    url: '/auth/api/param/' + id,
    method: 'get'
  })
}

// 新增接口参数
export function addParam(data: ApiParam): Promise<AjaxResult> {
  return request({
    url: '/auth/api/param',
    method: 'post',
    data: data
  })
}

// 修改接口参数
export function updateParam(data: ApiParam): Promise<AjaxResult> {
  return request({
    url: '/auth/api/param',
    method: 'put',
    data: data
  })
}

// 删除接口参数
export function delParam(id: number | string | Array<number | string>): Promise<AjaxResult> {
  return request({
    url: '/auth/api/param/' + id,
    method: 'delete'
  })
}


