import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  RepairCompleteForm,
  RepairCost,
  RepairCreateForm,
  RepairPartItem,
  RepairPartSaveForm,
  RepairQuery,
  RepairRecord,
  RepairUnrepairableForm,
} from '@/types/api/eam/repair'

/** 查询维修工单分页 */
export function listRepair(query: RepairQuery): Promise<TableDataInfo<RepairRecord[]>> {
  return request({ url: '/eam/repair/list', method: 'get', params: query })
}

/** 查询维修工单详情 */
export function getRepair(id: string): Promise<AjaxResult<RepairRecord>> {
  return request({ url: '/eam/repair/' + id, method: 'get' })
}

/** 工单费用明细（完结快照 + 实时备件成本） */
export function getRepairCost(id: string): Promise<AjaxResult<RepairCost>> {
  return request({ url: '/eam/repair/' + id + '/cost', method: 'get' })
}

/** 查询工单备件行（含领料单与出库成本快照） */
export function listRepairPart(id: string): Promise<AjaxResult<RepairPartItem[]>> {
  return request({ url: '/eam/repair/' + id + '/part', method: 'get' })
}

/** 手工报修（返回维修单ID） */
export function addRepair(data: RepairCreateForm): Promise<AjaxResult<string>> {
  return request({ url: '/eam/repair', method: 'post', data })
}

/** 开始维修（PENDING → REPAIRING） */
export function startRepair(id: string): Promise<AjaxResult> {
  return request({ url: '/eam/repair/' + id + '/start', method: 'post' })
}

/** 完结核验（→ COMPLETED，资产回 IN_USE，设备状态联动） */
export function completeRepair(id: string, data: RepairCompleteForm): Promise<AjaxResult> {
  return request({ url: '/eam/repair/' + id + '/complete', method: 'post', data })
}

/** 无法修复（→ UNREPAIRABLE） */
export function unrepairableRepair(id: string, data: RepairUnrepairableForm): Promise<AjaxResult> {
  return request({ url: '/eam/repair/' + id + '/unrepairable', method: 'post', data })
}

/** 登记备件并生成/并入领料草稿（返回草稿出库单ID） */
export function addRepairPart(id: string, data: RepairPartSaveForm): Promise<AjaxResult<string>> {
  return request({ url: '/eam/repair/' + id + '/part', method: 'post', data })
}
