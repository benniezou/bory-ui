import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { AssetInfo } from '@/types/api/asset/info'
import type {
  DeviceControlCard,
  DeviceImportForm,
  DeviceImportResult,
  DeviceListRow,
  DeviceMenuMapping,
  DeviceQuery,
  DeviceSaveForm,
  EqpDevice,
  SubDeviceForm,
} from '@/types/api/equipment/device'

/** 查询设备台账分页列表（按 menuType 分档，默认只列主设备） */
export function listDevices(query: DeviceQuery): Promise<TableDataInfo<DeviceListRow[]>> {
  return request({ url: '/equipment/device/list', method: 'get', params: query })
}

/** 查询菜单映射配置（分类范围/明细策略/编号前缀） */
export function getDeviceMapping(menuType: string): Promise<AjaxResult<DeviceMenuMapping>> {
  return request({ url: '/equipment/device/mapping/' + menuType, method: 'get' })
}

/** 查询可引入资产候选（分类范围内、未引入且未报废） */
export function listImportCandidates(params: {
  menuType: string
  keyword?: string
  pageNum?: number
  pageSize?: number
}): Promise<TableDataInfo<AssetInfo[]>> {
  return request({ url: '/equipment/device/import-candidates', method: 'get', params })
}

/** 查询《财产设备管制卡》聚合详情 */
export function getDeviceCard(id: string): Promise<AjaxResult<DeviceControlCard>> {
  return request({ url: '/equipment/device/' + id + '/card', method: 'get' })
}

/** 从固定资产批量引入设备（部分成功，返回跳过明细） */
export function importDevices(data: DeviceImportForm): Promise<AjaxResult<DeviceImportResult>> {
  return request({ url: '/equipment/device/import', method: 'post', data })
}

/** 保存设备运营字段与专业明细（资产来源字段只读） */
export function saveDeviceDetail(data: DeviceSaveForm): Promise<AjaxResult> {
  return request({ url: '/equipment/device/detail', method: 'put', data })
}

/** 查询直属子/辅设备（列表页树形展开懒加载） */
export function listSubDevices(id: string): Promise<AjaxResult<EqpDevice[]>> {
  return request({ url: '/equipment/device/' + id + '/children', method: 'get' })
}

/** 主设备下新建附属子设备（继承主设备资产卡片） */
export function addSubDevice(id: string, data: SubDeviceForm): Promise<AjaxResult<string>> {
  return request({ url: '/equipment/device/' + id + '/children', method: 'post', data })
}

/** 解绑/删除附属子设备 */
export function removeSubDevice(id: string, childId: string): Promise<AjaxResult> {
  return request({ url: '/equipment/device/' + id + '/children/' + childId, method: 'delete' })
}

/** 删除设备档案（存在批次外子设备时拒绝；删除后回退资产引入状态） */
export function deleteDevices(ids: string | string[]): Promise<AjaxResult> {
  const path = Array.isArray(ids) ? ids.join(',') : ids
  return request({ url: '/equipment/device/' + path, method: 'delete' })
}
