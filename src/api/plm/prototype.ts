import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  ProjectPrototype,
  ProjectPrototypeForm,
  ProjectPrototypeQuery,
  ProjectPrototypeTestStatusForm,
  ProjectQaLink,
  ProjectQaLinkForm,
} from '@/types/api/plm/prototype'

/** 试制分页列表（按轮次升序） */
export function listPrototype(query: ProjectPrototypeQuery): Promise<TableDataInfo<ProjectPrototype>> {
  return request({ url: '/pm/prototype/list', method: 'get', params: query })
}

/** 项目全部试制记录（按轮次升序，不分页；QA关联选择用） */
export function listProjectPrototypes(projectId: string): Promise<AjaxResult<ProjectPrototype[]>> {
  return request({ url: '/pm/prototype/project/' + projectId, method: 'get' })
}

/** 试制详情 */
export function getPrototype(id: string): Promise<AjaxResult<ProjectPrototype>> {
  return request({ url: '/pm/prototype/' + id, method: 'get' })
}

/** 新增试制（服务端发号并生成轮次，测试状态固定 PENDING；返回试制ID） */
export function addPrototype(data: ProjectPrototypeForm): Promise<AjaxResult<string>> {
  return request({ url: '/pm/prototype', method: 'post', data })
}

/** 修改试制（需回传 version；不允许跨项目移动） */
export function updatePrototype(data: ProjectPrototypeForm): Promise<AjaxResult> {
  return request({ url: '/pm/prototype', method: 'put', data })
}

/** 删除试制（批量；服务端级联软删该试制的品质检验批次关联） */
export function delPrototype(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/pm/prototype/' + ids, method: 'delete' })
}

/** 推进测试状态（值取字典 erp_pm_prototype_test_status，需回传 version） */
export function updatePrototypeTestStatus(
  id: string,
  data: ProjectPrototypeTestStatusForm,
): Promise<AjaxResult> {
  return request({ url: '/pm/prototype/' + id + '/test-status', method: 'post', data })
}

/** 品质检验批次关联列表（projectId 必填，prototypeId 可选） */
export function listQaLink(projectId: string, prototypeId?: string): Promise<AjaxResult<ProjectQaLink[]>> {
  return request({ url: '/pm/prototype/qa', method: 'get', params: { projectId, prototypeId } })
}

/** 新增品质检验批次关联（同项目/试制/批次不可重复） */
export function addQaLink(data: ProjectQaLinkForm): Promise<AjaxResult<string>> {
  return request({ url: '/pm/prototype/qa', method: 'post', data })
}

/** 解除品质检验批次关联 */
export function delQaLink(id: string): Promise<AjaxResult> {
  return request({ url: '/pm/prototype/qa/' + id, method: 'delete' })
}
