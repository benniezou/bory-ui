import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { JobLevel, JobLevelQuery, JobLevelSaveDTO } from '@/types/api/hrm'

/** 查询职级分页列表 */
export function listJobLevel(query: JobLevelQuery): Promise<TableDataInfo<JobLevel[]>> {
  return request({ url: '/hrm/job-level/list', method: 'get', params: query })
}

/** 查询职级详情 */
export function getJobLevel(id: string): Promise<AjaxResult<JobLevel>> {
  return request({ url: '/hrm/job-level/' + id, method: 'get' })
}

/** 新增职级 */
export function addJobLevel(data: JobLevelSaveDTO): Promise<AjaxResult<JobLevel>> {
  return request({ url: '/hrm/job-level', method: 'post', data })
}

/** 修改职级（levelCode 服务端沿用原值） */
export function updateJobLevel(data: JobLevelSaveDTO): Promise<AjaxResult<JobLevel>> {
  return request({ url: '/hrm/job-level', method: 'put', data })
}

/** 删除职级（逻辑删除） */
export function delJobLevel(id: string): Promise<AjaxResult> {
  return request({ url: '/hrm/job-level/' + id, method: 'delete' })
}
