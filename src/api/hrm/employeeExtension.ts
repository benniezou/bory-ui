import type { AjaxResult } from '@/types'
import request from '@/utils/request'
import type { HrmExtension, HrmExtensionSaveDTO } from '@/types/api/hrm'

/** 查询员工扩展信息（不存在时 data 为 null） */
export function getEmployeeExtension(employeeId: string): Promise<AjaxResult<HrmExtension | null>> {
  return request({ url: '/hrm/employee-extension/' + employeeId, method: 'get' })
}

/** 保存员工扩展信息（按 employeeId upsert） */
export function saveEmployeeExtension(data: HrmExtensionSaveDTO): Promise<AjaxResult<HrmExtension>> {
  return request({ url: '/hrm/employee-extension', method: 'put', data })
}
