import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  ProjectRequirement,
  ProjectRequirementDetail,
  ProjectRequirementForm,
  ProjectRequirementQuery,
  ProjectRequirementReviseForm,
} from '@/types/api/plm/requirement'

/** 需求分页列表（按需求编号升序、版本号倒序：同一需求的各版本相邻排列） */
export function listRequirement(query: ProjectRequirementQuery): Promise<TableDataInfo<ProjectRequirement>> {
  return request({ url: '/pm/requirement/list', method: 'get', params: query })
}

/** 需求详情（当前版本 + 同需求编号的完整版本链） */
export function getRequirement(id: string): Promise<AjaxResult<ProjectRequirementDetail>> {
  return request({ url: '/pm/requirement/' + id, method: 'get' })
}

/** 新增需求（服务端发号、版本号 1、状态取字典默认 DRAFT；返回需求ID） */
export function addRequirement(data: ProjectRequirementForm): Promise<AjaxResult<string>> {
  return request({ url: '/pm/requirement', method: 'post', data })
}

/**
 * 需求修订：生成同需求编号的下一版本（旧版本置 CLOSED、状态变更仅在此发生）
 * 返回新版本需求ID；changeReason 与 version 必填。
 */
export function reviseRequirement(id: string, data: ProjectRequirementReviseForm): Promise<AjaxResult<string>> {
  return request({ url: '/pm/requirement/' + id + '/revise', method: 'post', data })
}

/** 修改需求（需回传 version；历史版本只读，服务端拒绝） */
export function updateRequirement(data: ProjectRequirementForm): Promise<AjaxResult> {
  return request({ url: '/pm/requirement', method: 'put', data })
}

/** 删除需求（按ID批量，逐条校验项目可编辑） */
export function delRequirement(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/pm/requirement/' + ids, method: 'delete' })
}
