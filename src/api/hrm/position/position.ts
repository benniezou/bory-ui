import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { Position, PositionQuery, PositionSaveDTO } from '@/types/api/hrm'

/** 查询岗位分页列表 */
export function listPosition(query: PositionQuery): Promise<TableDataInfo<Position[]>> {
  return request({ url: '/hrm/position/list', method: 'get', params: query })
}

/** 查询岗位详情 */
export function getPosition(id: string): Promise<AjaxResult<Position>> {
  return request({ url: '/hrm/position/' + id, method: 'get' })
}

/** 新增岗位 */
export function addPosition(data: PositionSaveDTO): Promise<AjaxResult<Position>> {
  return request({ url: '/hrm/position', method: 'post', data })
}

/** 修改岗位（positionCode 服务端沿用原值；jobLevelId 非空时校验存在且 ACTIVE） */
export function updatePosition(data: PositionSaveDTO): Promise<AjaxResult<Position>> {
  return request({ url: '/hrm/position', method: 'put', data })
}

/** 删除岗位（逻辑删除） */
export function delPosition(id: string): Promise<AjaxResult> {
  return request({ url: '/hrm/position/' + id, method: 'delete' })
}
