import request from '@/utils/request'
import type {
  VehicleCategory,
  Vehicle,
  VehicleCategoryOption
} from '@/types/gad/vehicle/vehicle'

/**
 * GAD-08 车辆管理接口。
 *
 * 【路径铁律】每个函数必须能对上后端 Controller 的 @RequestMapping：
 *   分类  -> /gad/vehicle/category
 *   车辆  -> /gad/vehicle/car
 * 改这里之前先改 Controller，或反过来；两边不一致时前端会 404 而不是报错。
 *
 * 【companyId】一律显式传，不从 token 猜。后端每个查询都按 company_id 过滤，
 * 少传一个参数就是跨公司读到别人的数据（AC-GAD-03：跨公司默认拒绝）。
 */

// ------------------------------------------------------------------ 分类

export function listCategory(params: {
  companyId: number
  keyword?: string
  status?: string
}) {
  return request({ url: '/gad/vehicle/category/list', method: 'get', params })
}

/** 树形，供 el-tree-select 使用 */
export function treeCategory(params: { companyId: number; onlyActive?: boolean }) {
  return request({
    url: '/gad/vehicle/category/tree',
    method: 'get',
    params
  }) as Promise<{ data: VehicleCategory[] }>
}

export function getCategory(id: number, companyId: number) {
  return request({ url: `/gad/vehicle/category/${id}`, method: 'get', params: { companyId } })
}

export function addCategory(data: VehicleCategory) {
  return request({ url: '/gad/vehicle/category', method: 'post', data })
}

export function updateCategory(data: VehicleCategory) {
  return request({ url: '/gad/vehicle/category', method: 'put', data })
}

export function delCategory(id: number, companyId: number) {
  return request({
    url: `/gad/vehicle/category/${id}`,
    method: 'delete',
    params: { companyId }
  })
}

// ------------------------------------------------------------------ 车辆

export function listCar(params: {
  companyId: number
  pageNum?: number
  pageSize?: number
  keyword?: string
  categoryId?: number
  vehicleStatus?: string
}) {
  return request({ url: '/gad/vehicle/car/list', method: 'get', params })
}

export function getCar(id: number, companyId: number) {
  return request({ url: `/gad/vehicle/car/${id}`, method: 'get', params: { companyId } })
}

export function addCar(data: Vehicle) {
  return request({ url: '/gad/vehicle/car', method: 'post', data })
}

export function updateCar(data: Vehicle) {
  return request({ url: '/gad/vehicle/car', method: 'put', data })
}

export function delCar(id: number, companyId: number) {
  return request({ url: `/gad/vehicle/car/${id}`, method: 'delete', params: { companyId } })
}

/** 报废。reason 必填，后端会写进状态历史 */
export function scrapCar(id: number, companyId: number, reason: string) {
  return request({
    url: `/gad/vehicle/car/${id}/scrap`,
    method: 'put',
    params: { companyId, reason }
  })
}

/** 锁定 / 解锁 */
export function lockCar(id: number, companyId: number, lock: boolean, reason: string) {
  return request({
    url: `/gad/vehicle/car/${id}/lock`,
    method: 'put',
    params: { companyId, lock, reason }
  })
}
