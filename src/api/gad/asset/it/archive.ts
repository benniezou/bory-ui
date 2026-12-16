import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  ItArchiveComputer,
  ItArchiveImportResult,
  ItArchivePortable,
  ItArchiveQuery,
  ItArchiveServer,
  ItArchiveType,
  ItImportCandidate,
} from '@/types/api/gad/asset/it/archive'

/** 可引入候选资产（按档案类型过滤资产大类：电脑/服务器） */
export function listItImportCandidates(
  itType: ItArchiveType,
  keyword?: string
): Promise<AjaxResult<ItImportCandidate[]>> {
  return request({ url: '/asset/it/archive/candidates', method: 'get', params: { itType, keyword } })
}

/** 批量引入（返回成功/跳过明细） */
export function importItArchives(
  itType: ItArchiveType,
  assetIds: string[]
): Promise<AjaxResult<ItArchiveImportResult>> {
  return request({ url: '/asset/it/archive/import/' + itType, method: 'post', data: assetIds })
}

/** 电脑档案分页 */
export function listItComputers(query: ItArchiveQuery): Promise<TableDataInfo<ItArchiveComputer>> {
  return request({ url: '/asset/it/archive/computer/list', method: 'get', params: query })
}

/** 服务器档案分页 */
export function listItServers(query: ItArchiveQuery): Promise<TableDataInfo<ItArchiveServer>> {
  return request({ url: '/asset/it/archive/server/list', method: 'get', params: query })
}

/** 便携设备档案分页 */
export function listItPortables(query: ItArchiveQuery): Promise<TableDataInfo<ItArchivePortable>> {
  return request({ url: '/asset/it/archive/portable/list', method: 'get', params: query })
}
