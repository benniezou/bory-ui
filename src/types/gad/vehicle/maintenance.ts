import type { TagType } from '@/utils/gad/common/display'

export type Id = string

export type MaintenanceType = 'REPAIR' | 'PREVENTIVE' | 'EMERGENCY' | 'OVERHAUL' | 'OTHER'

export type MaintenanceSource = 'MANUAL' | 'CHECK' | 'FAULT' | 'PLAN'

export type MaintenanceStatus =
  | 'REGISTERED'
  | 'CONFIRMED'
  | 'IN_PROGRESS'
  | 'WAITING_ACCEPTANCE'
  | 'COMPLETED'
  | 'CANCELLED'

export type MaintenanceItemType = 'REPAIR' | 'PART' | 'LABOR' | 'INSPECTION' | 'OTHER'

export interface VehicleMaintenanceQuery {
  pageNum: number
  pageSize: number
  companyId?: string
  siteId?: string
  vehicleId?: string
  maintenanceType?: string
  maintenanceSource?: string
  maintenanceStatus?: string
  keyword?: string
  dateFrom?: string
  dateTo?: string
}

export interface VehicleMaintenanceVO {
  id: Id
  companyId?: string | null
  siteId?: string | null
  maintenanceNo?: string | null
  vehicleId?: string | null
  maintenanceType?: MaintenanceType | string | null
  maintenanceSource?: MaintenanceSource | string | null
  sourceRecordId?: string | null
  maintenanceTitle?: string | null
  problemDescription?: string | null
  maintenanceVendorId?: string | null
  maintenanceVendorName?: string | null
  plannedStartAt?: string | null
  actualStartAt?: string | null
  actualEndAt?: string | null
  mileageReading?: string | null
  operatingHours?: string | null
  maintenanceAmount?: string | null
  currencyCode?: string | null
  maintenanceStatus?: MaintenanceStatus | string | null
  vehicleUnavailable?: number | null
  acceptedBy?: string | null
  acceptedAt?: string | null
  remark?: string | null
  createdBy?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface VehicleMaintenanceLineVO {
  id?: string | null
  maintenanceId?: string | null
  lineNo?: number | null
  itemType?: MaintenanceItemType | string | null
  itemName?: string | null
  itemDescription?: string | null
  quantity?: string | null
  unitCode?: string | null
  unitPrice?: string | null
  lineAmount?: string | null
  resultDescription?: string | null
  createdAt?: string | null
}

export interface VehicleMaintenanceDetailVO extends VehicleMaintenanceVO {
  lines?: VehicleMaintenanceLineVO[]
}

export interface VehicleMaintenanceUpsertPayload {
  companyId: Id
  siteId: Id
  vehicleId: Id
  maintenanceType: MaintenanceType
  maintenanceSource?: MaintenanceSource | null
  sourceRecordId?: Id | null
  maintenanceTitle: string
  problemDescription?: string | null
  maintenanceVendorId?: Id | null
  maintenanceVendorName?: string | null
  plannedStartAt?: string | null
  actualStartAt?: string | null
  actualEndAt?: string | null
  mileageReading?: number | string | null
  operatingHours?: number | string | null
  maintenanceAmount?: number | string | null
  currencyCode?: string | null
  vehicleUnavailable?: 0 | 1 | null
  remark?: string | null
}

export interface VehicleMaintenanceLineInput {
  lineNo: number
  itemType: MaintenanceItemType
  itemName: string
  itemDescription?: string | null
  quantity: number | string
  unitCode?: string | null
  unitPrice?: number | string | null
  lineAmount?: number | string | null
  resultDescription?: string | null
}

export interface VehicleMaintenanceStartPayload {
  companyId: Id
  actualStartAt?: string | null
  reason?: string | null
}

export interface VehicleMaintenanceFinishPayload {
  companyId: Id
  actualEndAt?: string | null
  reason?: string | null
}

export interface VehicleMaintenanceActionPayload {
  companyId: Id
  reason?: string | null
  comment?: string | null
  remark?: string | null
}

export const MAINTENANCE_TYPE_OPTIONS: Array<{ value: MaintenanceType; label: string }> = [
  { value: 'REPAIR', label: '维修' },
  { value: 'PREVENTIVE', label: '保养' },
  { value: 'EMERGENCY', label: '抢修' },
  { value: 'OVERHAUL', label: '大修' },
  { value: 'OTHER', label: '其他' }
]

export const MAINTENANCE_SOURCE_OPTIONS: Array<{ value: MaintenanceSource; label: string }> = [
  { value: 'MANUAL', label: '手工登记' },
  { value: 'CHECK', label: '检查发现' },
  { value: 'FAULT', label: '故障报修' },
  { value: 'PLAN', label: '保养计划' }
]

export const MAINTENANCE_STATUS_OPTIONS: Array<{ value: MaintenanceStatus; label: string }> = [
  { value: 'REGISTERED', label: '已登记' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'IN_PROGRESS', label: '维修中' },
  { value: 'WAITING_ACCEPTANCE', label: '待验收' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'CANCELLED', label: '已取消' }
]

export const MAINTENANCE_ITEM_TYPE_OPTIONS: Array<{ value: MaintenanceItemType; label: string }> = [
  { value: 'REPAIR', label: '维修' },
  { value: 'PART', label: '配件' },
  { value: 'LABOR', label: '工时' },
  { value: 'INSPECTION', label: '检查' },
  { value: 'OTHER', label: '其他' }
]

export const VEHICLE_UNAVAILABLE_OPTIONS: Array<{ value: '1' | '0'; label: string }> = [
  { value: '1', label: '停用车辆' },
  { value: '0', label: '不停用车辆' }
]

export function maintenanceTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = MAINTENANCE_TYPE_OPTIONS.find(
    (item: { value: string; label: string }) => item.value === value
  )
  return found ? found.label : value
}

export function maintenanceSourceLabel(value?: string | null): string {
  if (!value) return '—'
  const found = MAINTENANCE_SOURCE_OPTIONS.find(
    (item: { value: string; label: string }) => item.value === value
  )
  return found ? found.label : value
}

export function maintenanceStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = MAINTENANCE_STATUS_OPTIONS.find(
    (item: { value: string; label: string }) => item.value === value
  )
  return found ? found.label : value
}

export function maintenanceStatusTagType(value?: string | null): TagType {
  if (value === 'REGISTERED') return 'info'
  if (value === 'CONFIRMED') return 'info'
  if (value === 'IN_PROGRESS') return 'warning'
  if (value === 'WAITING_ACCEPTANCE') return 'warning'
  if (value === 'COMPLETED') return 'success'
  if (value === 'CANCELLED') return 'danger'
  return 'info'
}

export function maintenanceItemTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = MAINTENANCE_ITEM_TYPE_OPTIONS.find(
    (item: { value: string; label: string }) => item.value === value
  )
  return found ? found.label : value
}

export function vehicleUnavailableLabel(value?: number | string | null): string {
  if (value === 1 || value === '1') return '停用车辆'
  if (value === 0 || value === '0') return '不停用车辆'
  return '—'
}
