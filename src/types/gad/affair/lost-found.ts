import type { TagType } from '@/utils/gad/common/display'

/** GAD-09 行政事务 - 失物招领类型契约（对应 `/gad/affair/lost-found`）。 */

export type LostFoundRecordType = 'FOUND' | 'LOST'
export type LostFoundItemCategory = 'DOCUMENT' | 'ELECTRONIC' | 'PERSONAL_ITEM' | 'KEY' | 'OTHER'
export type LostFoundItemStatus =
  | 'REGISTERED'
  | 'STORED'
  | 'CLAIM_PENDING'
  | 'CLAIMED'
  | 'RETURNED'
  | 'TRANSFERRED'
  | 'DESTROYED'
  | 'CLOSED'
export type LostFoundClaimStatus =
  | 'SUBMITTED'
  | 'VERIFIED'
  | 'APPROVED'
  | 'REJECTED'
  | 'DELIVERED'
  | 'CANCELLED'
export type LostFoundReviewResult = 'PENDING' | 'APPROVED' | 'REJECTED'

export interface LostFoundRecordQuery {
  companyId: string
  pageNum: number
  pageSize: number
  recordType?: string
  itemStatus?: string
  itemCategory?: string
  keyword?: string
}

export interface LostFoundRecordUpsertPayload {
  companyId: string
  siteId?: string | null
  recordType: string
  itemCategory: string
  itemName: string
  itemDescription?: string | null
  foundLocationId?: string | null
  foundLocationSnapshot?: string | null
  foundAt?: string | null
  ownerEmployeeId?: string | null
  ownerName?: string | null
  retentionUntil?: string | null
  fileRelationId?: string | null
  remark?: string | null
}

export interface LostFoundActionPayload {
  reason?: string | null
  comment?: string | null
  remark?: string | null
  storageLocationId?: string | null
  custodianId?: string | null
  retentionUntil?: string | null
}

export interface LostFoundRecordVO {
  id: string
  companyId: string
  siteId?: string | null
  recordNo?: string | null
  recordType?: string | null
  itemCategory?: string | null
  itemName?: string | null
  itemDescription?: string | null
  foundLocationId?: string | null
  foundLocationSnapshot?: string | null
  foundAt?: string | null
  reportedBy?: string | null
  ownerEmployeeId?: string | null
  ownerName?: string | null
  storageLocationId?: string | null
  custodianId?: string | null
  itemStatus?: string | null
  storageAt?: string | null
  retentionUntil?: string | null
  fileRelationId?: string | null
  remark?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface LostFoundClaimQuery {
  companyId: string
  pageNum: number
  pageSize: number
  claimStatus?: string
  lostFoundId?: string
  claimantEmployeeId?: string
  keyword?: string
}

export interface LostFoundClaimPayload {
  companyId: string
  lostFoundId: string
  claimantEmployeeId: string
  claimantName: string
  claimantDepartmentId?: string | null
  claimDescription: string
  remark?: string | null
}

export interface LostFoundClaimVO {
  id: string
  companyId: string
  claimNo?: string | null
  lostFoundId?: string | null
  claimantEmployeeId?: string | null
  claimantName?: string | null
  claimantDepartmentId?: string | null
  claimDescription?: string | null
  identityVerified?: number | null
  verificationBy?: string | null
  verificationAt?: string | null
  claimStatus?: string | null
  reviewResult?: string | null
  reviewedBy?: string | null
  reviewedAt?: string | null
  deliveredBy?: string | null
  deliveredAt?: string | null
  claimantConfirmed?: number | null
  remark?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export const LOST_FOUND_RECORD_TYPE_OPTIONS: Array<{ value: LostFoundRecordType; label: string }> = [
  { value: 'FOUND', label: '拾得物品' },
  { value: 'LOST', label: '遗失物品' }
]

export const LOST_FOUND_ITEM_CATEGORY_OPTIONS: Array<{ value: LostFoundItemCategory; label: string }> = [
  { value: 'DOCUMENT', label: '证件文档' },
  { value: 'ELECTRONIC', label: '电子产品' },
  { value: 'PERSONAL_ITEM', label: '随身物品' },
  { value: 'KEY', label: '钥匙' },
  { value: 'OTHER', label: '其他' }
]

export const LOST_FOUND_ITEM_STATUS_OPTIONS: Array<{ value: LostFoundItemStatus; label: string }> = [
  { value: 'REGISTERED', label: '已登记' },
  { value: 'STORED', label: '已入库' },
  { value: 'CLAIM_PENDING', label: '认领处理中' },
  { value: 'CLAIMED', label: '已认领' },
  { value: 'RETURNED', label: '已归还' },
  { value: 'TRANSFERRED', label: '已移交' },
  { value: 'DESTROYED', label: '已销毁' },
  { value: 'CLOSED', label: '已关闭' }
]

export const LOST_FOUND_CLAIM_STATUS_OPTIONS: Array<{ value: LostFoundClaimStatus; label: string }> = [
  { value: 'SUBMITTED', label: '已提交' },
  { value: 'VERIFIED', label: '已核验' },
  { value: 'APPROVED', label: '已批准' },
  { value: 'REJECTED', label: '已驳回' },
  { value: 'DELIVERED', label: '已发放' },
  { value: 'CANCELLED', label: '已取消' }
]

export const LOST_FOUND_CLOSABLE_STATUSES: string[] = ['CLAIMED', 'RETURNED', 'TRANSFERRED', 'DESTROYED']
export const LOST_FOUND_ACTIVE_CLAIM_STATUSES: string[] = ['SUBMITTED', 'VERIFIED', 'APPROVED']
export const LOST_FOUND_CANCELLABLE_CLAIM_STATUSES: string[] = ['SUBMITTED', 'VERIFIED']

export function lostFoundRecordTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = LOST_FOUND_RECORD_TYPE_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function lostFoundItemCategoryLabel(value?: string | null): string {
  if (!value) return '—'
  const found = LOST_FOUND_ITEM_CATEGORY_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function lostFoundItemStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = LOST_FOUND_ITEM_STATUS_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function lostFoundItemStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'REGISTERED':
      return 'info'
    case 'STORED':
      return 'success'
    case 'CLAIM_PENDING':
      return 'warning'
    case 'CLAIMED':
    case 'RETURNED':
      return 'success'
    case 'TRANSFERRED':
      return 'warning'
    case 'DESTROYED':
    case 'CLOSED':
      return 'danger'
    default:
      return 'info'
  }
}

export function lostFoundClaimStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = LOST_FOUND_CLAIM_STATUS_OPTIONS.find((item) => item.value === value)
  return found ? found.label : value
}

export function lostFoundClaimStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'SUBMITTED':
      return 'info'
    case 'VERIFIED':
      return 'warning'
    case 'APPROVED':
      return 'success'
    case 'REJECTED':
    case 'CANCELLED':
      return 'danger'
    case 'DELIVERED':
      return 'success'
    default:
      return 'info'
  }
}

export function lostFoundReviewResultLabel(value?: string | null): string {
  if (!value) return '—'
  if (value === 'PENDING') return '待审核'
  if (value === 'APPROVED') return '已通过'
  if (value === 'REJECTED') return '已驳回'
  return value
}

export function lostFoundReviewResultTagType(value?: string | null): TagType {
  if (value === 'APPROVED') return 'success'
  if (value === 'REJECTED') return 'danger'
  return 'info'
}
