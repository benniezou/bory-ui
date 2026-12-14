import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { HrmOrgPosition, HrmOrgPositionQuery, HrmOrgPositionSaveDTO } from '@/types/api/hrm'

/** 查询组织岗位编制分页列表 */
export function listOrgPosition(query: HrmOrgPositionQuery): Promise<TableDataInfo<HrmOrgPosition[]>> {
  return request({ url: '/hrm/org-position/list', method: 'get', params: query })
}

/** 查询组织岗位编制详情 */
export function getOrgPosition(id: string): Promise<AjaxResult<HrmOrgPosition>> {
  return request({ url: '/hrm/org-position/' + id, method: 'get' })
}

/** 新增组织岗位编制（唯一键 (org, position, effectiveStart) 由 DB 兜底） */
export function addOrgPosition(data: HrmOrgPositionSaveDTO): Promise<AjaxResult<HrmOrgPosition>> {
  return request({ url: '/hrm/org-position', method: 'post', data })
}

/** 修改组织岗位编制（org/position/effectiveStart 冻结） */
export function updateOrgPosition(data: HrmOrgPositionSaveDTO): Promise<AjaxResult<HrmOrgPosition>> {
  return request({ url: '/hrm/org-position', method: 'put', data })
}

/** 删除组织岗位编制（逻辑删除） */
export function delOrgPosition(id: string): Promise<AjaxResult> {
  return request({ url: '/hrm/org-position/' + id, method: 'delete' })
}
