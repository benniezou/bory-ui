import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  PmcChangeApplyResult,
  PmcChangeAuditRequest,
  PmcChangeFieldGroup,
  PmcChangeOrder,
  PmcChangeOrderQuery,
  PmcChangeSaveRequest,
} from '@/types/api/pmc/change'

/** 可变更字段白名单（两种 bizType 各一组：白名单 + 显式排除项），前端只按它渲染下拉，不许手写列名 */
export function listChangeFields(): Promise<AjaxResult<PmcChangeFieldGroup[]>> {
  return request({ url: '/pmc/change/fields', method: 'get' })
}

/** 变更单分页列表（单号/来源单号模糊，来源类型/审核状态/生效状态精确，行含派生 lineCount） */
export function listChange(query: PmcChangeOrderQuery): Promise<TableDataInfo<PmcChangeOrder[]>> {
  return request({ url: '/pmc/change/list', method: 'get', params: query })
}

/** 变更单详情（头 + 行，行含 old/new 值快照与逐行生效痕迹） */
export function getChange(id: string): Promise<AjaxResult<PmcChangeOrder>> {
  return request({ url: '/pmc/change/' + id, method: 'get' })
}

/** 新建变更单：PMC_CHANGE 发号，目标快照与行 old 值由服务端回填，初始 DRAFT；返回完整 VO */
export function addChange(data: PmcChangeSaveRequest): Promise<AjaxResult<PmcChangeOrder>> {
  return request({ url: '/pmc/change', method: 'post', data })
}

/** 修改变更单：仅 DRAFT；行整体替换重编行号、old 值重新快照 */
export function updateChange(data: PmcChangeSaveRequest): Promise<AjaxResult> {
  return request({ url: '/pmc/change', method: 'put', data })
}

/** 批量删除变更单：仅 DRAFT（头逻辑删、行物理删） */
export function delChange(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/pmc/change/' + ids, method: 'delete' })
}

/** 提交审核：DRAFT → PENDING，服务端写申请人/申请时间并复核目标对象状态 */
export function submitChange(id: string): Promise<AjaxResult> {
  return request({ url: '/pmc/change/' + id + '/submit', method: 'put' })
}

/** 审核：仅 PENDING 可审；approved=true → APPROVED 等待生效，false → REJECTED（意见前端拦截必填） */
export function auditChange(id: string, data: PmcChangeAuditRequest): Promise<AjaxResult> {
  return request({ url: '/pmc/change/' + id + '/audit', method: 'put', data })
}

/** 生效：仅 APPROVED 且未 APPLIED；逐行写回目标对象（成功行不回滚），返回逐行结果与头汇总 */
export function applyChange(id: string): Promise<AjaxResult<PmcChangeApplyResult>> {
  return request({ url: '/pmc/change/' + id + '/apply', method: 'post' })
}
