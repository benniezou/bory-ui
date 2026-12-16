import request from '@/utils/request'
import type { AjaxResult, TableDataInfo, DashboardQueryParams, Dashboard } from '@/types'

export function changeDashboardStatus(id: number | string, status: string) {
  const data = {
    id,
    status
  }
  return request({
    url: '/dashboard/info/changeStatus',
    method: 'put',
    data: data
  })
}


// 查询看板信息列表
export function listDashboard(query: DashboardQueryParams): Promise<TableDataInfo<Dashboard[]>> {
  return request({
    url: '/dashboard/info/list',
    method: 'get',
    params: query
  })
}

// 查询看板信息详细
export function getDashboard(id: number | string): Promise<AjaxResult<Dashboard>> {
  return request({
    url: '/dashboard/info/' + id,
    method: 'get'
  })
}

// 新增看板信息
export function addDashboard(data: Dashboard): Promise<AjaxResult> {
  return request({
    url: '/dashboard/info',
    method: 'post',
    data: data
  })
}

// 修改看板信息
export function updateDashboard(data: Dashboard): Promise<AjaxResult> {
  return request({
    url: '/dashboard/info',
    method: 'put',
    data: data
  })
}

// 删除看板信息
export function delDashboard(id: number | string | Array<number | string>): Promise<AjaxResult> {
  return request({
    url: '/dashboard/info/' + id,
    method: 'delete'
  })
}


