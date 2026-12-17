import type { TagType } from '@/utils/gad/common/display'

/** GAD-09 行政事务 - 邮件快递类型契约（对应 `/gad/affair/mail`）。 */

export type MailType = 'INCOMING' | 'OUTGOING' | 'INTERNAL'
export type MailCategory = 'LETTER' | 'PARCEL' | 'DOCUMENT' | 'OTHER'
export type MailStatus =
  | 'REGISTERED'
  | 'RECEIVED'
  | 'NOTIFIED'
  | 'PICKED_UP'
  | 'DELIVERED'
  | 'RETURNED'
  | 'CANCELLED'
export type MailHandoverType = 'RECEIVE' | 'TRANSFER' | 'DELIVER' | 'RETURN'

export interface MailQuery {
  companyId: string
  pageNum: number
  pageSize: number
  mailType?: string
  mailStatus?: string
  mailCategory?: string
  recipientEmployeeId?: string
  keyword?: string
  dateFrom?: string
  dateTo?: string
}

export interface MailUpsertPayload {
  companyId: string
  siteId?: string | null
  mailType: string
  mailCategory?: string | null
  trackingNo?: string | null
  courierCompany?: string | null
  senderName?: string | null
  senderCompany?: string | null
  senderContact?: string | null
  recipientEmployeeId?: string | null
  recipientName: string
  recipientDepartmentId?: string | null
  recipientMobile?: string | null
  receivedLocationId?: string | null
  receivedAt?: string | null
  sentAt?: string | null
  mailDescription?: string | null
  mailQuantity?: number | null
  remark?: string | null
}

export interface MailActionPayload {
  reason?: string | null
  comment?: string | null
  remark?: string | null
}

export interface MailHandoverPayload {
  handoverType: string
  fromPersonId?: string | null
  fromPersonName?: string | null
  toPersonId?: string | null
  toPersonName: string
  handoverAt?: string | null
  handoverLocationId?: string | null
  signatureFileRelationId?: string | null
  handoverRemark?: string | null
}

export interface MailRegisterVO {
  id: string
  companyId: string
  siteId?: string | null
  mailNo?: string | null
  mailType?: string | null
  mailCategory?: string | null
  trackingNo?: string | null
  courierCompany?: string | null
  senderName?: string | null
  senderCompany?: string | null
  senderContact?: string | null
  recipientEmployeeId?: string | null
  recipientName?: string | null
  recipientDepartmentId?: string | null
  recipientMobile?: string | null
  receivedLocationId?: string | null
  receivedAt?: string | null
  sentAt?: string | null
  mailDescription?: string | null
  mailQuantity?: number | null
  mailStatus?: string | null
  notifiedAt?: string | null
  pickedUpAt?: string | null
  remark?: string | null
  registeredBy?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface MailHandoverVO {
  id: string
  companyId?: string | null
  mailId?: string | null
  handoverType?: string | null
  fromPersonId?: string | null
  fromPersonName?: string | null
  toPersonId?: string | null
  toPersonName?: string | null
  handoverAt?: string | null
  handoverLocationId?: string | null
  signatureFileRelationId?: string | null
  handoverRemark?: string | null
  recordedBy?: string | null
  createdAt?: string | null
}

export interface MailDetailVO extends MailRegisterVO {
  handovers?: MailHandoverVO[] | null
}

export const MAIL_TYPE_OPTIONS: Array<{ value: MailType; label: string }> = [
  { value: 'INCOMING', label: '收件' },
  { value: 'OUTGOING', label: '寄件' },
  { value: 'INTERNAL', label: '内部传递' }
]

export const MAIL_CATEGORY_OPTIONS: Array<{ value: MailCategory; label: string }> = [
  { value: 'LETTER', label: '信件' },
  { value: 'PARCEL', label: '包裹' },
  { value: 'DOCUMENT', label: '文件' },
  { value: 'OTHER', label: '其他' }
]

export const MAIL_STATUS_OPTIONS: Array<{ value: MailStatus; label: string }> = [
  { value: 'REGISTERED', label: '已登记' },
  { value: 'RECEIVED', label: '已签收' },
  { value: 'NOTIFIED', label: '已通知' },
  { value: 'PICKED_UP', label: '已取件' },
  { value: 'DELIVERED', label: '已送达' },
  { value: 'RETURNED', label: '已退回' },
  { value: 'CANCELLED', label: '已取消' }
]

export const MAIL_HANDOVER_TYPE_OPTIONS: Array<{ value: MailHandoverType; label: string }> = [
  { value: 'RECEIVE', label: '签收' },
  { value: 'TRANSFER', label: '转交' },
  { value: 'DELIVER', label: '送达' },
  { value: 'RETURN', label: '退回' }
]

export function mailTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = MAIL_TYPE_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function mailCategoryLabel(value?: string | null): string {
  if (!value) return '—'
  const found = MAIL_CATEGORY_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function mailStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = MAIL_STATUS_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function mailStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'REGISTERED':
      return 'info'
    case 'RECEIVED':
      return 'warning'
    case 'NOTIFIED':
      return 'warning'
    case 'PICKED_UP':
      return 'success'
    case 'DELIVERED':
      return 'success'
    case 'RETURNED':
      return 'danger'
    case 'CANCELLED':
      return 'danger'
    default:
      return 'info'
  }
}

export function mailHandoverTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = MAIL_HANDOVER_TYPE_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}
