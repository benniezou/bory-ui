import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { HrmOrg, HrmOrgMoveDTO, HrmOrgQuery, HrmOrgSaveDTO, HrmOrgStatusDTO } from '@/types/api/hrm'

/** 查询组织分页列表 */
export function listOrg(query: HrmOrgQuery): Promise<TableDataInfo<HrmOrg[]>> {
  return request({ url: '/hrm/organization/list', method: 'get', params: query })
}

/** 查询组织树（根节点为 parentId 为 null 的公司根组织） */
export function treeOrg(): Promise<AjaxResult<HrmOrg[]>> {
  return request({ url: '/hrm/organization/tree', method: 'get' })
}

/** 查询组织结构版本（乐观锁，写操作必须回传） */
export function getOrgVersion(): Promise<AjaxResult<number>> {
  return request({ url: '/hrm/organization/version', method: 'get' })
}

/** 查询组织详情 */
export function getOrg(id: string): Promise<AjaxResult<HrmOrg>> {
  return request({ url: '/hrm/organization/' + id, method: 'get' })
}

/** 创建公司根组织（仅空树时可用） */
export function addOrgRoot(): Promise<AjaxResult<HrmOrg>> {
  return request({ url: '/hrm/organization/root', method: 'post' })
}

/** 新增组织 */
export function addOrg(data: HrmOrgSaveDTO): Promise<AjaxResult<HrmOrg>> {
  return request({ url: '/hrm/organization', method: 'post', data })
}

/** 修改组织（携带 structureVersion 乐观锁；parentId/status 不走本接口） */
export function updateOrg(data: HrmOrgSaveDTO): Promise<AjaxResult<HrmOrg>> {
  return request({ url: '/hrm/organization', method: 'put', data })
}

/** 移动组织（目标父节点须非自身子树） */
export function moveOrg(data: HrmOrgMoveDTO): Promise<AjaxResult> {
  return request({ url: '/hrm/organization/move', method: 'put', data })
}

/** 组织启停（携带 structureVersion 做启停审计） */
export function changeOrgStatus(data: HrmOrgStatusDTO): Promise<AjaxResult> {
  return request({ url: '/hrm/organization/status', method: 'put', data })
}

/** 删除组织（逻辑删除） */
export function delOrg(id: string): Promise<AjaxResult> {
  return request({ url: '/hrm/organization/' + id, method: 'delete' })
}
