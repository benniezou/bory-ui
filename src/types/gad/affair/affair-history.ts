import type { TagType } from '@/utils/gad/common/display'

/** GAD-09 行政事务 - 行政事务档案类型契约（对应 `/gad/affair/history`）。 */

export type AffairBusinessType = 'SERVICE' | 'MAIL' | 'SEAL' | 'INSPECTION' | 'LOST_FOUND' | 'CLAIM' | 'OTHER'
export type AffairChangeType = 'CREATE' | 'UPDATE' | 'SUBMIT' | 'REVIEW' | 'TRANSFER' | 'CONFIRM' | 'CANCEL' | 'CLOSE'
export type AffairFileCategory = 'APPLICATION' | 'PROOF' | 'PHOTO' | 'REPORT' | 'CONTRACT' | 'OTHER'

export interface AffairHistoryQuery {
  companyId: string
  pageNum: number
  pageSize: number
  businessType?: string
  businessId?: string
  changeType?: string
  operatorId?: string
  operatedFrom?: string
  operatedTo?: string
}

export interface AffairHistoryVO {
  id: string
  companyId: string
  businessType?: string | null
  businessId?: string | null
  changeType?: string | null
  beforeSnapshot?: string | null
  afterSnapshot?: string | null
  changeReason?: string | null
  operatorId?: string | null
  operatedAt?: string | null
  createdAt?: string | null
}

export interface AffairFileVO {
  id: string
  companyId: string
  businessType?: string | null
  businessId?: string | null
  fileRelationId?: string | null
  fileCategory?: string | null
  isCover?: number | null
  relationStatus?: string | null
  createdBy?: string | null
  createdAt?: string | null
}

export interface AffairFileBindPayload {
  companyId: string
  businessType: string
  businessId: string
  fileRelationId: string
  fileCategory: string
  isCover?: number | null
}

export interface AffairFileUnbindPayload {
  companyId: string
  businessType: string
  businessId: string
  fileRelationId: string
}

export const AFFAIR_BUSINESS_TYPE_OPTIONS: Array<{ value: AffairBusinessType; label: string }> = [
  { value: 'SERVICE', label: '行政服务' },
  { value: 'MAIL', label: '邮件快递' },
  { value: 'SEAL', label: '印章档案' },
  { value: 'INSPECTION', label: '行政巡检' },
  { value: 'LOST_FOUND', label: '失物招领' },
  { value: 'CLAIM', label: '失物认领' },
  { value: 'OTHER', label: '其他' }
]

export const AFFAIR_CHANGE_TYPE_OPTIONS: Array<{ value: AffairChangeType; label: string }> = [
  { value: 'CREATE', label: '创建' },
  { value: 'UPDATE', label: '更新' },
  { value: 'SUBMIT', label: '提交' },
  { value: 'REVIEW', label: '审核' },
  { value: 'TRANSFER', label: '流转' },
  { value: 'CONFIRM', label: '确认' },
  { value: 'CANCEL', label: '取消' },
  { value: 'CLOSE', label: '关闭' }
]

export const AFFAIR_FILE_CATEGORY_OPTIONS: Array<{ value: AffairFileCategory; label: string }> = [
  { value: 'APPLICATION', label: '申请材料' },
  { value: 'PROOF', label: '证明文件' },
  { value: 'PHOTO', label: '现场照片' },
  { value: 'REPORT', label: '报告' },
  { value: 'CONTRACT', label: '合同' },
  { value: 'OTHER', label: '其他' }
]

export function affairBusinessTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = AFFAIR_BUSINESS_TYPE_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function affairChangeTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = AFFAIR_CHANGE_TYPE_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function affairChangeTypeTagType(value?: string | null): TagType {
  switch (value) {
    case 'CREATE':
      return 'info'
    case 'SUBMIT':
      return 'warning'
    case 'REVIEW':
      return 'warning'
    case 'CONFIRM':
      return 'success'
    case 'CLOSE':
      return 'success'
    case 'CANCEL':
      return 'danger'
    default:
      return 'info'
  }
}

export function affairFileCategoryLabel(value?: string | null): string {
  if (!value) return '—'
  const found = AFFAIR_FILE_CATEGORY_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function affairFileRelationStatusLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'ACTIVE') return '有效'
  if (value === 'INACTIVE') return '已解除'
  return value
}

export function affairFileRelationStatusTagType(value?: string | null): TagType {
  return value === 'ACTIVE' ? 'success' : 'info'
}
