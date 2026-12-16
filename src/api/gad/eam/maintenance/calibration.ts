import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type {
  CalibrationQuery,
  CalibrationRecord,
  CalibrationRenewForm,
} from '@/types/api/gad/eam/maintenance/calibration'

/** 查询校准台账分页 */
export function listCalibration(query: CalibrationQuery): Promise<TableDataInfo<CalibrationRecord>> {
  return request({ url: '/eam/calibration/list', method: 'get', params: query })
}

/** 查询校准台账详情 */
export function getCalibration(id: string): Promise<AjaxResult<CalibrationRecord>> {
  return request({ url: '/eam/calibration/' + id, method: 'get' })
}

/** 新建台账（一台设备一条有效台账，按周期计算到期日） */
export function addCalibration(data: CalibrationRecord): Promise<AjaxResult> {
  return request({ url: '/eam/calibration', method: 'post', data })
}

/** 编辑台账（需回传 version；周期/校准日变化时重算到期日） */
export function updateCalibration(data: CalibrationRecord): Promise<AjaxResult> {
  return request({ url: '/eam/calibration', method: 'put', data })
}

/** 删除台账（逻辑删除，删除后同设备可重建） */
export function delCalibration(ids: string | string[]): Promise<AjaxResult> {
  return request({ url: '/eam/calibration/' + ids, method: 'delete' })
}

/** 续期（更新上次校准日并重算到期日） */
export function renewCalibration(id: string, data: CalibrationRenewForm): Promise<AjaxResult> {
  return request({ url: '/eam/calibration/' + id + '/renew', method: 'post', data })
}
