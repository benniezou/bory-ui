/**
 * GAD 统一附件类型（GAD-FE-04.4.4）。
 *
 * 前端只管理文件引用和页面状态，不直接操作存储服务器。
 * 文件名、MIME、大小、状态最终都以服务端校验结果为准。
 */
export type Id = string

export type FileStatus = 'UPLOADING' | 'TEMPORARY' | 'BOUND' | 'FAILED' | 'EXPIRED'

export type FileCategory = 'IMAGE' | 'DOCUMENT' | 'SPREADSHEET' | 'PDF' | 'OTHER'

export interface FileInfo {
  fileId: Id
  fileName: string
  originalName: string
  extension: string
  mimeType: string
  fileSize: number
  category: FileCategory
  status: FileStatus
  previewAvailable: boolean
  uploadedAt?: string
  uploadedBy?: string
}

export interface FileUploadResult {
  fileId: Id
  fileName: string
  originalName: string
  status: 'TEMPORARY'
}

export interface AttachmentBindRequest {
  businessType: string
  businessId: Id
  fileIds: Id[]
}

export interface AttachmentBindResult {
  businessId: Id
  boundFileIds: Id[]
  failedFileIds: Id[]
}

export interface FileUploadOptions {
  businessType: string
  maxFileSize?: number
  maxCount?: number
  accept?: string[]
  multiple?: boolean
}

/**
 * 下载/预览接口可能返回短期 URL、Blob，或两者的组合。
 * 不能假设一定返回字符串；组件按实际类型消费。
 */
export interface FileAccess {
  url?: string
  blob?: Blob
  fileName?: string
  mimeType?: string
  expiresAt?: string
}
