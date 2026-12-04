import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  AssetRepairCompleteForm,
  AssetRepairCost,
  AssetRepairCreateForm,
  AssetRepairPartForm,
  AssetRepairPartItem,
  AssetRepairQuery,
  AssetRepairRecord,
  AssetRepairUnrepairableForm,
} from '@/types/api/asset/repair'

/** 查询维修工单分页 */
export function listRepair(query: AssetRepairQuery): Promise<TableDataInfo<AssetRepairRecord[]>> {
  return request({ url: '/asset/repair/list', method: 'get', params: query })
}

/** 查询维修工单详情 */
export function getRepair(id: string): Promise<AjaxResult<AssetRepairRecord>> {
  return request({ url: '/asset/repair/' + id, method: 'get' })
}

/** 手工报修（返回维修单ID） */
export function createRepair(data: AssetRepairCreateForm): Promise<AjaxResult<string>> {
  return request({ url: '/asset/repair', method: 'post', data })
}

/** 开始维修（PENDING → REPAIRING） */
export function startRepair(id: string): Promise<AjaxResult> {
  return request({ url: '/asset/repair/' + id + '/start', method: 'post' })
}

/** 完结核验（PENDING/REPAIRING → COMPLETED，资产回 IN_USE） */
export function completeRepair(id: string, data: AssetRepairCompleteForm): Promise<AjaxResult> {
  return request({ url: '/asset/repair/' + id + '/complete', method: 'post', data })
}

/** 无法修复（PENDING/REPAIRING → UNREPAIRABLE，资产保持 REPAIRING） */
export function markUnrepairable(id: string, data: AssetRepairUnrepairableForm): Promise<AjaxResult> {
  return request({ url: '/asset/repair/' + id + '/unrepairable', method: 'post', data })
}

/** 查询工单备件行（含领料单与出库成本快照） */
export function listRepairParts(id: string): Promise<AjaxResult<AssetRepairPartItem[]>> {
  return request({ url: '/asset/repair/' + id + '/part', method: 'get' })
}

/** 登记备件并生成/并入领料草稿（返回草稿出库单ID） */
export function saveRepairParts(id: string, data: AssetRepairPartForm): Promise<AjaxResult<string>> {
  return request({ url: '/asset/repair/' + id + '/part', method: 'post', data })
}

/** 工单费用明细（完结快照 + 实时备件成本 + 补领差异） */
export function getRepairCost(id: string): Promise<AjaxResult<AssetRepairCost>> {
  return request({ url: '/asset/repair/' + id + '/cost', method: 'get' })
}

/** 单台设备累计备件成本（只算已过账出库单） */
export function getAssetPartCost(assetId: string): Promise<AjaxResult<number>> {
  return request({ url: '/asset/repair/part-cost', method: 'get', params: { assetId } })
}

export type { AssetRepairRecord }
