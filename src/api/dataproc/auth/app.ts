import request from '@/utils/request'
import type { AjaxResult, TableDataInfo, ApiAppQueryParams, ApiApp } from '@/types'

// 查询应用信息列表
export function listApp(query: ApiAppQueryParams): Promise<TableDataInfo<ApiApp[]>> {
  return request({
    url: '/auth/api/info/list',
    method: 'get',
    params: query
  })
}

// 查询应用信息详细
export function getApp(id: number | string): Promise<AjaxResult<ApiApp>> {
  return request({
    url: '/auth/api/info/' + id,
    method: 'get'
  })
}

// 新增应用信息
export function addApp(data: ApiApp): Promise<AjaxResult> {
  return request({
    url: '/auth/api/info',
    method: 'post',
    data: data
  })
}

// 修改应用信息
export function updateApp(data: ApiApp): Promise<AjaxResult> {
  return request({
    url: '/auth/api/info',
    method: 'put',
    data: data
  })
}

// 删除应用信息
export function delApp(id: number | string | Array<number | string>): Promise<AjaxResult> {
  return request({
    url: '/auth/api/info/' + id,
    method: 'delete'
  })
}


