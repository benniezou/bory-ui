import request from '@/utils/request'
import type { AjaxResult, TableDataInfo, ApiCorpQueryParams, ApiCorp } from '@/types'

// 查询公司信息列表
export function listCorp(query: ApiCorpQueryParams): Promise<TableDataInfo<ApiCorp[]>> {
  return request({
    url: '/auth/api/corp/list',
    method: 'get',
    params: query
  })
}

// 查询公司信息详细
export function getCorp(id: number | string): Promise<AjaxResult<ApiCorp>> {
  return request({
    url: '/auth/api/corp/' + id,
    method: 'get'
  })
}

// 新增公司信息
export function addCorp(data: ApiCorp): Promise<AjaxResult> {
  return request({
    url: '/auth/api/corp',
    method: 'post',
    data: data
  })
}

// 修改公司信息
export function updateCorp(data: ApiCorp): Promise<AjaxResult> {
  return request({
    url: '/auth/api/corp',
    method: 'put',
    data: data
  })
}

// 删除公司信息
export function delCorp(id: number | string | Array<number | string>): Promise<AjaxResult> {
  return request({
    url: '/auth/api/corp/' + id,
    method: 'delete'
  })
}


