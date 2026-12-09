import type { AjaxResult } from '@/types'
import request from '@/utils/request'
import type { PmProjectMember, PmProjectMemberSaveForm } from '@/types/api/pm/phase'

/** 项目成员列表（可按成员状态过滤） */
export function listProjectMembers(
  projectId: string,
  memberStatus?: string,
): Promise<AjaxResult<PmProjectMember[]>> {
  return request({
    url: '/pm/member/project/' + projectId,
    method: 'get',
    params: { memberStatus },
  })
}

/** 成员详情 */
export function getMember(id: string): Promise<AjaxResult<PmProjectMember>> {
  return request({ url: '/pm/member/' + id, method: 'get' })
}

/** 新增成员（返回成员ID；主成员唯一由服务端保证） */
export function addMember(data: PmProjectMemberSaveForm): Promise<AjaxResult<string>> {
  return request({ url: '/pm/member', method: 'post', data })
}

/** 修改成员（需回传 version） */
export function updateMember(data: PmProjectMemberSaveForm): Promise<AjaxResult> {
  return request({ url: '/pm/member', method: 'put', data })
}

/** 成员退出（置 LEFT 并记录退出日期） */
export function leaveMember(id: string): Promise<AjaxResult> {
  return request({ url: '/pm/member/' + id + '/leave', method: 'post' })
}
