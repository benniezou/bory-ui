import type { AjaxResult } from '@/types'
import request from '@/utils/request'
import type {
  AssetItComputer,
  AssetItInfoDevice,
  AssetItPortable,
  AssetItServer,
  AssetTransferLog,
} from '@/types/api/gad/asset/it/extension'
import type { ItServerDetail } from '@/types/api/gad/asset/it/archive'

/** 查询信息设备扩展（无档案时 data 为 null） */
export function getItInfoDevice(assetId: string): Promise<AjaxResult<AssetItInfoDevice | null>> {
  return request({ url: '/asset/it/info/' + assetId, method: 'get' })
}

/** 保存信息设备扩展（按 assetId 新增或更新） */
export function saveItInfoDevice(data: AssetItInfoDevice): Promise<AjaxResult> {
  return request({ url: '/asset/it/info/save', method: 'post', data })
}

/** 查询电脑扩展（无档案时 data 为 null） */
export function getItComputer(assetId: string): Promise<AjaxResult<AssetItComputer | null>> {
  return request({ url: '/asset/it/computer/' + assetId, method: 'get' })
}

/** 保存电脑扩展（按 assetId 新增或更新） */
export function saveItComputer(data: AssetItComputer): Promise<AjaxResult> {
  return request({ url: '/asset/it/computer/save', method: 'post', data })
}

/** 查询服务器扩展（无档案时 data 为 null） */
export function getItServer(assetId: string): Promise<AjaxResult<AssetItServer | null>> {
  return request({ url: '/asset/it/server/' + assetId, method: 'get' })
}

/** 保存服务器扩展（按 assetId 新增或更新，含同机柜 U 位冲突校验） */
export function saveItServer(data: AssetItServer): Promise<AjaxResult> {
  return request({ url: '/asset/it/server/save', method: 'post', data })
}

/** 查询服务器详情（主档 + 磁盘/网络/服务 + 配置历史；无档案时后端返回业务错误） */
export function getItServerDetail(assetId: string): Promise<AjaxResult<ItServerDetail>> {
  return request({ url: '/asset/it/server/' + assetId + '/detail', method: 'get' })
}

/** 查询便携设备扩展（无档案时 data 为 null） */
export function getItPortable(assetId: string): Promise<AjaxResult<AssetItPortable | null>> {
  return request({ url: '/asset/it/portable/' + assetId, method: 'get' })
}

/** 保存便携设备扩展（按 assetId 新增或更新） */
export function saveItPortable(data: AssetItPortable): Promise<AjaxResult> {
  return request({ url: '/asset/it/portable/save', method: 'post', data })
}

/** 登记资产流转（服务端同事务联动主档状态/部门/保管人/地点并生成流转单号） */
export function executeAssetTransfer(data: AssetTransferLog): Promise<AjaxResult<AssetTransferLog>> {
  return request({ url: '/asset/it/transfer/execute', method: 'post', data })
}

/** 查询资产流转轨迹（按发生时间倒序） */
export function listAssetTransferLogs(assetId: string): Promise<AjaxResult<AssetTransferLog[]>> {
  return request({ url: '/asset/it/transfer/logs/' + assetId, method: 'get' })
}
