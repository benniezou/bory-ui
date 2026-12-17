import type { TagType } from '@/utils/gad/common/display'

export type FileRelationStatus = 'ACTIVE' | 'INACTIVE'

export interface FileRelationQuery {
  companyId: string
  pageNum: number
  pageSize: number
  businessDomain?: string
  businessType?: string
  businessId?: string
  fileCategory?: string
  relationStatus?: string
}

export interface FileRelationItemPayload {
  fileId: string
  fileCategory: string
  fileName: string
  fileExtension?: string | null
  mimeType?: string | null
  fileSize?: number | null
  fileVersion?: number
  isCover?: number
}

export interface FileRelationBindPayload {
  companyId: string
  businessDomain: string
  businessType: string
  businessId: string
  files: FileRelationItemPayload[]
}

export interface FileRelationVO {
  id: string
  companyId: string
  businessDomain: string
  businessType: string
  businessId: string
  fileId: string
  fileCategory: string
  fileName: string
  fileExtension?: string | null
  mimeType?: string | null
  fileSize?: string | null
  fileVersion?: number | null
  isCover?: number | null
  relationStatus?: FileRelationStatus | string | null
  createdBy?: string | null
  createdAt?: string | null
  updatedBy?: string | null
  updatedAt?: string | null
}

export const FILE_RELATION_STATUS_OPTIONS: Array<{ value: FileRelationStatus; label: string }> = [
  { value: 'ACTIVE', label: '有效' },
  { value: 'INACTIVE', label: '已解绑' }
]

export function fileRelationStatusLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'ACTIVE') return '有效'
  if (value === 'INACTIVE') return '已解绑'
  return value
}

export function fileRelationStatusTagType(value?: string | null): TagType {
  return value === 'ACTIVE' ? 'success' : 'info'
}

export function coverLabel(value?: number | null): string {
  return value === 1 ? '是' : '否'
}

/** 文件大小（字节）展示为 B / KB / MB；非数字原样返回。 */
export function formatFileSize(value?: string | number | null): string {
  if (value === null || value === undefined || value === '') return '—'
  const size = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(size) || size < 0) return String(value)
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / 1024 / 1024).toFixed(2)} MB`
}
