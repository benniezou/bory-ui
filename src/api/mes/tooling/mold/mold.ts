import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  Mold,
  MoldComponentForm,
  MoldDetail,
  MoldFileForm,
  MoldForm,
  MoldOwnershipForm,
  MoldProductForm,
  MoldQuery,
  MoldScrapForm,
  MoldSiteChangeForm,
} from '@/types/api/mes/tooling/mold/mold'

/** 查询模具档案分页列表 */
export function listMold(query: MoldQuery): Promise<TableDataInfo<Mold[]>> {
  return request({ url: '/tooling/mold/list', method: 'get', params: query })
}

/** 查询模具档案详情（主档 + 寿命台账/状态历史/位置历史） */
export function getMold(id: string): Promise<AjaxResult<MoldDetail>> {
  return request({ url: '/tooling/mold/' + id, method: 'get' })
}

/** 模具建档（状态 DRAFT，同事务写 INIT 台账；返回模具ID） */
export function addMold(data: MoldForm): Promise<AjaxResult<string>> {
  return request({ url: '/tooling/mold', method: 'post', data })
}

/** 模具主档编辑（编号不可变；所有权/位置走专用操作） */
export function updateMold(data: MoldForm): Promise<AjaxResult> {
  return request({ url: '/tooling/mold', method: 'put', data })
}

/** 模具删除（仅草稿/已报废且无使用中记录） */
export function delMold(id: string): Promise<AjaxResult> {
  return request({ url: '/tooling/mold/' + id, method: 'delete' })
}

/** 启用/停用（只改 enabled，不动 status） */
export function changeMoldEnabled(id: string, enabled: number): Promise<AjaxResult> {
  return request({ url: '/tooling/mold/' + id + '/enable', method: 'put', data: { enabled } })
}

/** 提交验收：DRAFT → PENDING_ACCEPTANCE */
export function submitMold(id: string): Promise<AjaxResult> {
  return request({ url: '/tooling/mold/' + id + '/submit', method: 'post' })
}

/** 验收通过：PENDING_ACCEPTANCE → AVAILABLE */
export function acceptMold(id: string): Promise<AjaxResult> {
  return request({ url: '/tooling/mold/' + id + '/accept', method: 'post' })
}

/** 所有权变更（受保护操作：写状态日志旧→新与原因；离开 COMPANY 清空固定资产） */
export function changeMoldOwnership(id: string, data: MoldOwnershipForm): Promise<AjaxResult> {
  return request({ url: '/tooling/mold/' + id + '/ownership', method: 'put', data })
}

/** 位置移动（受保护操作：写位置日志前后值与原因） */
export function changeMoldSite(id: string, data: MoldSiteChangeForm): Promise<AjaxResult> {
  return request({ url: '/tooling/mold/' + id + '/site', method: 'put', data })
}

/** 报废（非 IN_USE 且无 USING：置 SCRAPPED + enabled=0） */
export function scrapMold(id: string, data: MoldScrapForm): Promise<AjaxResult> {
  return request({ url: '/tooling/mold/' + id + '/scrap', method: 'put', data })
}

/** 新增适用产品（物料 + 可选 BOM；同模具仅一个默认项） */
export function addMoldProduct(moldId: string, data: MoldProductForm): Promise<AjaxResult<string>> {
  return request({ url: '/tooling/mold/' + moldId + '/products', method: 'post', data })
}

/** 编辑适用产品（置默认时后端先清其他行） */
export function updateMoldProduct(moldId: string, id: string, data: MoldProductForm): Promise<AjaxResult> {
  return request({ url: '/tooling/mold/' + moldId + '/products/' + id, method: 'put', data })
}

/** 删除适用产品（物理删除） */
export function delMoldProduct(moldId: string, id: string): Promise<AjaxResult> {
  return request({ url: '/tooling/mold/' + moldId + '/products/' + id, method: 'delete' })
}

/** 新增组件（编号模具内唯一） */
export function addMoldComponent(moldId: string, data: MoldComponentForm): Promise<AjaxResult<string>> {
  return request({ url: '/tooling/mold/' + moldId + '/components', method: 'post', data })
}

/** 编辑组件（当前寿命不受入参影响） */
export function updateMoldComponent(moldId: string, id: string, data: MoldComponentForm): Promise<AjaxResult> {
  return request({ url: '/tooling/mold/' + moldId + '/components/' + id, method: 'put', data })
}

/** 删除组件（物理删除） */
export function delMoldComponent(moldId: string, id: string): Promise<AjaxResult> {
  return request({ url: '/tooling/mold/' + moldId + '/components/' + id, method: 'delete' })
}

/** 登记附件元数据（文件本体走 /common/upload） */
export function addMoldFile(moldId: string, data: MoldFileForm): Promise<AjaxResult<string>> {
  return request({ url: '/tooling/mold/' + moldId + '/files', method: 'post', data })
}

/** 删除附件（物理删除，不删磁盘文件） */
export function delMoldFile(moldId: string, id: string): Promise<AjaxResult> {
  return request({ url: '/tooling/mold/' + moldId + '/files/' + id, method: 'delete' })
}

export type { Mold }
