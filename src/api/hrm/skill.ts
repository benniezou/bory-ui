import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { HrmSkill, HrmSkillQuery, HrmSkillSaveDTO, HrmSkillUpdateDTO } from '@/types/api/hrm'

/** 查询员工技能分页列表 */
export function listSkill(query: HrmSkillQuery): Promise<TableDataInfo<HrmSkill[]>> {
  return request({ url: '/hrm/employee-skill/list', method: 'get', params: query })
}

/** 查询员工技能详情 */
export function getSkill(id: string): Promise<AjaxResult<HrmSkill>> {
  return request({ url: '/hrm/employee-skill/' + id, method: 'get' })
}

/** 新增员工技能 */
export function addSkill(data: HrmSkillSaveDTO): Promise<AjaxResult<HrmSkill>> {
  return request({ url: '/hrm/employee-skill', method: 'post', data })
}

/** 修改员工技能（不含核验列，核验结果只经 verify 盖章） */
export function updateSkill(data: HrmSkillUpdateDTO): Promise<AjaxResult<HrmSkill>> {
  return request({ url: '/hrm/employee-skill', method: 'put', data })
}

/** 删除员工技能（逻辑删除） */
export function delSkill(id: string): Promise<AjaxResult> {
  return request({ url: '/hrm/employee-skill/' + id, method: 'delete' })
}

/** 核验员工技能（服务端盖章 verifiedBy/verifiedTime） */
export function verifySkill(id: string): Promise<AjaxResult> {
  return request({ url: '/hrm/employee-skill/' + id + '/verify', method: 'post' })
}
