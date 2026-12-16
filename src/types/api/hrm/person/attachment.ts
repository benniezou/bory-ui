import type { PageDomain } from '../../common'

/* ==================== 员工附件（hr_employee_attachment，仅元数据） ==================== */

/** 员工附件（remove 为物理删除） */
export interface Attachment {
  id: string
  companyId?: string
  employeeId: string
  employmentId: string | null
  attachmentType: string
  fileName: string
  filePath: string
  fileSize: number | null
  fileExtension: string | null
  fileHash: string | null
  securityLevel: string | null
  uploadBy: string | null
  uploadTime: string | null
  remark: string | null
}

/** 员工附件分页查询参数 */
export interface AttachmentQuery extends PageDomain {
  employeeId?: string
  employmentId?: string
  attachmentType?: string
  securityLevel?: string
}

/** 员工附件登记入参（上传走系统通用上传，本接口只登记元数据） */
export interface AttachmentSaveDTO {
  employeeId: string
  employmentId?: string | null
  attachmentType: string
  fileName: string
  filePath: string
  fileSize?: number | null
  fileExtension?: string | null
  fileHash?: string | null
  securityLevel?: string | null
  remark?: string | null
}

/** 员工附件修改入参（仅文件名/密级/备注可改） */
export interface AttachmentUpdateDTO {
  id: string
  fileName?: string | null
  securityLevel?: string | null
  remark?: string | null
}
