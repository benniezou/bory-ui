import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { Change, ChangeQuery, ChangeSaveDTO } from '@/types/api/hrm'

/** 查询人事异动分页列表 */
export function listChange(query: ChangeQuery): Promise<TableDataInfo<Change[]>> {
  return request({ url: '/hrm/employee-change/list', method: 'get', params: query })
}

/** 查询人事异动详情 */
export function getChange(id: string): Promise<AjaxResult<Change>> {
  return request({ url: '/hrm/employee-change/' + id, method: 'get' })
}

/** 新增人事异动单（落 DRAFT + PENDING） */
export function addChange(data: ChangeSaveDTO): Promise<AjaxResult<Change>> {
  return request({ url: '/hrm/employee-change', method: 'post', data })
}

/** 审批人事异动单（DRAFT/PENDING → APPROVED） */
export function approveChange(id: string): Promise<AjaxResult> {
  return request({ url: '/hrm/employee-change/approve/' + id, method: 'put' })
}

/** 执行人事异动单（消费 afterSnapshot 落库并回写 executeStatus） */
export function executeChange(id: string): Promise<AjaxResult> {
  return request({ url: '/hrm/employee-change/execute/' + id, method: 'put' })
}
