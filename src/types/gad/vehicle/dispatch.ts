import type { TagType } from '@/utils/gad/common/display'

export type Id = string | number

export type VehicleDispatchType = 'OFFICIAL' | 'LOGISTICS' | 'PLANT' | 'TASK' | 'SELF_USE'
export type VehicleDispatchSource = 'APPLICATION' | 'TASK' | 'SELF_REGISTER' | 'MANUAL'
export type VehicleDispatchStatus =
  | 'DRAFT'
  | 'CONFIRMED'
  | 'IN_PROGRESS'
  | 'RETURNED'
  | 'COMPLETED'
  | 'CANCELLED'

export interface VehicleDispatchQuery {
  companyId: string
  siteId?: string
  applicationId?: string
  vehicleId?: string
  driverId?: string
  dispatchType?: VehicleDispatchType | ''
  dispatchSource?: VehicleDispatchSource | ''
  dispatchStatus?: VehicleDispatchStatus | ''
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface VehicleDispatchVO {
  id: string
  companyId: string
  siteId: string
  dispatchNo: string
  applicationId: string | null
  vehicleId: string | null
  driverId: string | null
  dispatchType: string
  dispatchSource: string
  dispatchDate: string | null
  plannedDepartureAt: string | null
  plannedReturnAt: string | null
  startLocationId: string | null
  destinationLocationId: string | null
  dispatchPurpose: string | null
  passengerSnapshot: string | null
  dispatchStatus: string
  confirmedBy: string | null
  confirmedAt: string | null
  remark: string | null
  version: number | null
  createdBy: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface VehicleDispatchUpsertPayload {
  companyId: string
  siteId: string
  applicationId?: string | null
  vehicleId: string
  driverId?: string | null
  dispatchType: VehicleDispatchType
  dispatchSource: VehicleDispatchSource
  /** yyyy-MM-dd */
  dispatchDate: string
  /** yyyy-MM-dd HH:mm:ss */
  plannedDepartureAt?: string | null
  /** yyyy-MM-dd HH:mm:ss */
  plannedReturnAt?: string | null
  startLocationId?: string | null
  destinationLocationId?: string | null
  dispatchPurpose?: string | null
  passengerSnapshot?: string | null
  remark?: string | null
}

export interface VehicleDispatchCancelPayload {
  companyId: string
  reason?: string | null
}

export const DISPATCH_TYPE_LABELS: Record<VehicleDispatchType, string> = {
  OFFICIAL: '公务派车',
  LOGISTICS: '物流派车',
  PLANT: '厂内派车',
  TASK: '任务派车',
  SELF_USE: '自用'
}

export const DISPATCH_TYPE_OPTIONS: Array<{ value: VehicleDispatchType; label: string }> = [
  { value: 'OFFICIAL', label: '公务派车' },
  { value: 'LOGISTICS', label: '物流派车' },
  { value: 'PLANT', label: '厂内派车' },
  { value: 'TASK', label: '任务派车' },
  { value: 'SELF_USE', label: '自用' }
]

export const DISPATCH_SOURCE_LABELS: Record<VehicleDispatchSource, string> = {
  APPLICATION: '用车申请',
  TASK: '任务单',
  SELF_REGISTER: '自主登记',
  MANUAL: '手工创建'
}

export const DISPATCH_SOURCE_OPTIONS: Array<{ value: VehicleDispatchSource; label: string }> = [
  { value: 'APPLICATION', label: '用车申请' },
  { value: 'TASK', label: '任务单' },
  { value: 'SELF_REGISTER', label: '自主登记' },
  { value: 'MANUAL', label: '手工创建' }
]

export const DISPATCH_STATUS_LABELS: Record<VehicleDispatchStatus, string> = {
  DRAFT: '草稿',
  CONFIRMED: '已确认',
  IN_PROGRESS: '执行中',
  RETURNED: '已归还',
  COMPLETED: '已完成',
  CANCELLED: '已取消'
}

export const DISPATCH_STATUS_OPTIONS: Array<{ value: VehicleDispatchStatus; label: string }> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'IN_PROGRESS', label: '执行中' },
  { value: 'RETURNED', label: '已归还' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'CANCELLED', label: '已取消' }
]

export function dispatchTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return DISPATCH_TYPE_LABELS[value as VehicleDispatchType] ?? value
}

export function dispatchSourceLabel(value?: string | null): string {
  if (!value) return '—'
  return DISPATCH_SOURCE_LABELS[value as VehicleDispatchSource] ?? value
}

export function dispatchStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return DISPATCH_STATUS_LABELS[value as VehicleDispatchStatus] ?? value
}

export function dispatchStatusTagType(value?: string | null): TagType {
  if (value === 'CONFIRMED' || value === 'RETURNED' || value === 'COMPLETED') return 'success'
  if (value === 'IN_PROGRESS') return 'warning'
  if (value === 'CANCELLED') return 'danger'
  return 'info'
}

export function isDispatchCancellable(status?: string | null): boolean {
  return status === 'DRAFT' || status === 'CONFIRMED'
}
