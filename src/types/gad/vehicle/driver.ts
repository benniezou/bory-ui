import type { TagType } from '@/utils/gad/common/display'

export type Id = string | number

export type VehicleDriverType = 'DRIVER' | 'FORKLIFT_OPERATOR' | 'BOTH'
export type VehicleDriverStatus = 'ACTIVE' | 'SUSPENDED' | 'INACTIVE'
export type VehicleQualificationStatus = 'PENDING' | 'QUALIFIED' | 'EXPIRED' | 'UNQUALIFIED'

export interface VehicleDriverQuery {
  companyId: string
  siteId?: string
  driverType?: VehicleDriverType | ''
  driverStatus?: VehicleDriverStatus | ''
  qualificationStatus?: VehicleQualificationStatus | ''
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface VehicleDriverVO {
  id: string
  companyId: string
  siteId: string
  employeeId: string
  employeeName: string
  employeeNo: string | null
  departmentId: string | null
  driverType: string
  mobile: string | null
  driverStatus: string
  qualificationStatus: string
  effectiveFrom: string | null
  effectiveTo: string | null
  remark: string | null
  createdBy: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface VehicleDriverUpsertPayload {
  companyId: string
  siteId: string
  employeeId: string
  employeeName: string
  employeeNo?: string | null
  departmentId?: string | null
  driverType: VehicleDriverType
  mobile?: string | null
  qualificationStatus?: VehicleQualificationStatus | null
  /** yyyy-MM-dd */
  effectiveFrom?: string | null
  /** yyyy-MM-dd */
  effectiveTo?: string | null
  remark?: string | null
}

export interface VehicleDriverStatusPayload {
  companyId: string
  targetStatus: VehicleDriverStatus
  reason?: string | null
}

export const DRIVER_TYPE_LABELS: Record<VehicleDriverType, string> = {
  DRIVER: '驾驶员',
  FORKLIFT_OPERATOR: '叉车操作人员',
  BOTH: '驾驶员兼叉车'
}

export const DRIVER_TYPE_OPTIONS: Array<{ value: VehicleDriverType; label: string }> = [
  { value: 'DRIVER', label: '驾驶员' },
  { value: 'FORKLIFT_OPERATOR', label: '叉车操作人员' },
  { value: 'BOTH', label: '驾驶员兼叉车' }
]

export const DRIVER_STATUS_LABELS: Record<VehicleDriverStatus, string> = {
  ACTIVE: '正常',
  SUSPENDED: '已暂停',
  INACTIVE: '已停用'
}

export const DRIVER_STATUS_OPTIONS: Array<{ value: VehicleDriverStatus; label: string }> = [
  { value: 'ACTIVE', label: '正常' },
  { value: 'SUSPENDED', label: '已暂停' },
  { value: 'INACTIVE', label: '已停用' }
]

export const QUALIFICATION_STATUS_LABELS: Record<VehicleQualificationStatus, string> = {
  PENDING: '待认定',
  QUALIFIED: '已合格',
  EXPIRED: '已过期',
  UNQUALIFIED: '不合格'
}

export const QUALIFICATION_STATUS_OPTIONS: Array<{
  value: VehicleQualificationStatus
  label: string
}> = [
  { value: 'PENDING', label: '待认定' },
  { value: 'QUALIFIED', label: '已合格' },
  { value: 'EXPIRED', label: '已过期' },
  { value: 'UNQUALIFIED', label: '不合格' }
]

export function driverTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return DRIVER_TYPE_LABELS[value as VehicleDriverType] ?? value
}

export function driverStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return DRIVER_STATUS_LABELS[value as VehicleDriverStatus] ?? value
}

export function qualificationStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return QUALIFICATION_STATUS_LABELS[value as VehicleQualificationStatus] ?? value
}

export function driverStatusTagType(value?: string | null): TagType {
  if (value === 'ACTIVE') return 'success'
  if (value === 'SUSPENDED') return 'warning'
  return 'info'
}

export function qualificationStatusTagType(value?: string | null): TagType {
  if (value === 'QUALIFIED') return 'success'
  if (value === 'PENDING') return 'warning'
  if (value === 'EXPIRED' || value === 'UNQUALIFIED') return 'danger'
  return 'info'
}

/** 状态机允许的目标状态：ACTIVE ⇄ SUSPENDED，ACTIVE/SUSPENDED → INACTIVE（终态） */
export function allowedDriverTargets(current?: string | null): VehicleDriverStatus[] {
  if (current === 'ACTIVE') return ['SUSPENDED', 'INACTIVE']
  if (current === 'SUSPENDED') return ['ACTIVE', 'INACTIVE']
  return []
}
