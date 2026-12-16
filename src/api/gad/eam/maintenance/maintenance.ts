import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  MaintenanceCompleteForm,
  MaintenanceQuery,
  MaintenanceTask,
} from '@/types/api/gad/eam/maintenance/maintenance'

/** 查询保养任务分页 */
export function listMaintenance(query: MaintenanceQuery): Promise<TableDataInfo<MaintenanceTask>> {
  return request({ url: '/eam/maintenance/list', method: 'get', params: query })
}

/** 查询保养任务详情 */
export function getMaintenance(id: string): Promise<AjaxResult<MaintenanceTask>> {
  return request({ url: '/eam/maintenance/' + id, method: 'get' })
}

/** 新建保养任务 */
export function addMaintenance(data: MaintenanceTask): Promise<AjaxResult> {
  return request({ url: '/eam/maintenance', method: 'post', data })
}

/** 修改保养任务（需回传 version） */
export function updateMaintenance(data: MaintenanceTask): Promise<AjaxResult> {
  return request({ url: '/eam/maintenance', method: 'put', data })
}

/** 删除保养任务 */
export function delMaintenance(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/eam/maintenance/' + ids, method: 'delete' })
}

/** 开始执行（SCHEDULED → EXECUTING，同设备串行） */
export function startMaintenance(id: string): Promise<AjaxResult> {
  return request({ url: '/eam/maintenance/' + id + '/start', method: 'post' })
}

/** 完工（EXECUTING → COMPLETED，设备状态联动） */
export function completeMaintenance(id: string, data: MaintenanceCompleteForm): Promise<AjaxResult> {
  return request({ url: '/eam/maintenance/' + id + '/complete', method: 'post', data })
}
