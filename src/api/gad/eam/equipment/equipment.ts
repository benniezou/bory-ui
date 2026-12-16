import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  Equipment,
  EquipmentDetail,
  EquipmentQuery,
  ImportCandidate,
  ImportCandidateQuery,
  ImportResult,
} from '@/types/api/gad/eam/equipment/equipment'

/** 设备档案分页 */
export function listEquipment(query: EquipmentQuery): Promise<TableDataInfo<Equipment>> {
  return request({ url: '/eam/equipment/list', method: 'get', params: query })
}

/** 设备详情（含资产与最近业务） */
export function getEquipment(id: string): Promise<AjaxResult<EquipmentDetail>> {
  return request({ url: '/eam/equipment/' + id, method: 'get' })
}

/** 编辑设备（仅运营字段生效；需回传 version） */
export function updateEquipment(data: Partial<Equipment>): Promise<AjaxResult> {
  return request({ url: '/eam/equipment', method: 'put', data })
}

/** 删除设备（逻辑删除） */
export function delEquipment(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/eam/equipment/' + ids, method: 'delete' })
}

/** 导出设备档案 */
export function exportEquipment(query: EquipmentQuery): Promise<Blob> {
  return request({ url: '/eam/equipment/export', method: 'post', params: query, responseType: 'blob' })
}

/** 可引入资产（B 门类、未报废、未引入） */
export function listImportCandidates(query: ImportCandidateQuery): Promise<AjaxResult<ImportCandidate[]>> {
  return request({ url: '/eam/equipment/import-candidates', method: 'get', params: query })
}

/** 批量引入（返回成功/跳过明细） */
export function importEquipments(assetIds: string[]): Promise<AjaxResult<ImportResult>> {
  return request({ url: '/eam/equipment/import', method: 'post', data: assetIds })
}

/** 同步资产快照 */
export function syncAsset(id: string): Promise<AjaxResult> {
  return request({ url: '/eam/equipment/' + id + '/sync-asset', method: 'post' })
}
