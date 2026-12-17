import type { TagType } from '@/utils/gad/common/display'

export type CanteenStatus = 'DRAFT' | 'ACTIVE' | 'SUSPENDED' | 'CLOSED'
export type CanteenServiceMode = 'DINE_IN' | 'TAKEAWAY' | 'BOTH'

export const CANTEEN_STATUS_OPTIONS: Array<{ value: CanteenStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'ACTIVE', label: '启用' },
  { value: 'SUSPENDED', label: '暂停' },
  { value: 'CLOSED', label: '关闭' }
]

export const CANTEEN_CREATE_STATUS_OPTIONS: Array<{ value: CanteenStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'ACTIVE', label: '启用' }
]

export const CANTEEN_SERVICE_MODE_OPTIONS: Array<{ value: CanteenServiceMode; label: string }> = [
  { value: 'DINE_IN', label: '堂食' },
  { value: 'TAKEAWAY', label: '外带' },
  { value: 'BOTH', label: '堂食与外带' }
]

export function canteenStatusLabel(value?: string | null): string {
  return CANTEEN_STATUS_OPTIONS.find((item: { value: CanteenStatus; label: string }) => item.value === value)?.label ?? (value ?? '-')
}

export function canteenStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'SUSPENDED') return 'warning'
  if (value === 'CLOSED') return 'danger'
  return 'info'
}

export function canteenServiceModeLabel(value?: string | null): string {
  return CANTEEN_SERVICE_MODE_OPTIONS.find((item: { value: CanteenServiceMode; label: string }) => item.value === value)?.label ?? (value ?? '-')
}

export interface CanteenQuery {
  companyId: string
  pageNum: number
  pageSize: number
  status?: string
  serviceMode?: string
  keyword?: string
}

export interface CanteenVO {
  id: string
  companyId: string
  canteenCode: string
  canteenName: string
  locationId: string
  addressSnapshot: string | null
  contactPerson: string | null
  contactMobile: string | null
  capacity: number | null
  serviceMode: string | null
  openingDate: string | null
  closingDate: string | null
  status: string
  remark: string | null
  createdBy?: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface CanteenUpsertPayload {
  companyId: string
  canteenCode: string
  canteenName: string
  locationId: string
  addressSnapshot?: string | null
  contactPerson?: string | null
  contactMobile?: string | null
  capacity?: number | null
  serviceMode?: string | null
  openingDate?: string | null
  closingDate?: string | null
  status?: string | null
  remark?: string | null
  changeReason?: string | null
}
