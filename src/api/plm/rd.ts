import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  ProjectBomLinkForm,
  ProjectRdDetail,
  ProjectRdProfile,
  ProjectRdProfileForm,
  ProjectRdQuery,
} from '@/types/api/plm/rd'

/** 研发档案分页列表（按创建时间倒序） */
export function listRdProfile(query: ProjectRdQuery): Promise<TableDataInfo<ProjectRdProfile>> {
  return request({ url: '/pm/rd/list', method: 'get', params: query })
}

/** 研发概览（按项目取：档案 + 生效BOM关联 + BOM变更履历） */
export function getRdDetail(projectId: string): Promise<AjaxResult<ProjectRdDetail>> {
  return request({ url: '/pm/rd/' + projectId, method: 'get' })
}

/** 新增研发档案（一个项目仅一条，重复新增服务端拒绝；返回档案ID） */
export function addRdProfile(data: ProjectRdProfileForm): Promise<AjaxResult<string>> {
  return request({ url: '/pm/rd', method: 'post', data })
}

/** 修改研发档案（需回传 version；不允许跨项目移动） */
export function updateRdProfile(data: ProjectRdProfileForm): Promise<AjaxResult> {
  return request({ url: '/pm/rd', method: 'put', data })
}

/** 删除研发档案（按项目ID） */
export function delRdProfile(projectId: string): Promise<AjaxResult> {
  return request({ url: '/pm/rd/' + projectId, method: 'delete' })
}

/**
 * 关联/替换项目BOM
 *
 * 首次关联直接生效；已存在生效关联时视为替换：changeReason 必填，
 * 服务端在同一事务内软删旧关联、写BOM履历、插入新生效关联。
 */
export function linkBom(data: ProjectBomLinkForm): Promise<AjaxResult<string>> {
  return request({ url: '/pm/rd/bom/link', method: 'post', data })
}

/** 解除项目BOM关联（服务端写一条「取消BOM关联」履历） */
export function unlinkBom(projectId: string): Promise<AjaxResult> {
  return request({ url: '/pm/rd/bom/' + projectId, method: 'delete' })
}
