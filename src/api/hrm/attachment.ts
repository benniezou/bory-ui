import type { AjaxResult, TableDataInfo } from '@/types'
import request from '@/utils/request'
import type { HrmAttachment, HrmAttachmentQuery, HrmAttachmentSaveDTO, HrmAttachmentUpdateDTO } from '@/types/api/hrm'

/** 查询员工附件分页列表（仅元数据） */
export function listAttachment(query: HrmAttachmentQuery): Promise<TableDataInfo<HrmAttachment[]>> {
  return request({ url: '/hrm/employee-attachment/list', method: 'get', params: query })
}

/** 查询员工附件详情 */
export function getAttachment(id: string): Promise<AjaxResult<HrmAttachment>> {
  return request({ url: '/hrm/employee-attachment/' + id, method: 'get' })
}

/** 登记员工附件元数据（文件上传走系统通用上传） */
export function addAttachment(data: HrmAttachmentSaveDTO): Promise<AjaxResult<HrmAttachment>> {
  return request({ url: '/hrm/employee-attachment', method: 'post', data })
}

/** 修改员工附件（仅文件名/密级/备注，路径/哈希不可改） */
export function updateAttachment(data: HrmAttachmentUpdateDTO): Promise<AjaxResult<HrmAttachment>> {
  return request({ url: '/hrm/employee-attachment', method: 'put', data })
}

/** 删除员工附件（物理删除） */
export function delAttachment(id: string): Promise<AjaxResult> {
  return request({ url: '/hrm/employee-attachment/' + id, method: 'delete' })
}
