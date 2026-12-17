import type { TagType } from '@/utils/gad/common/display'

export type Id = string

export type VehicleTaskType = 'LOGISTICS' | 'TRANSFER' | 'PRODUCTION_SUPPORT' | 'OTHER'

export type VehicleTaskStatus =
  | 'REGISTERED'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'

export interface VehicleTaskQuery {
  pageNum: number
  pageSize: number
  companyId?: string
  siteId?: string
  vehicleId?: string
  driverId?: string
  taskType?: string
  taskStatus?: string
  keyword?: string
}

export interface VehicleTaskVO {
  id: Id
  companyId?: string | null
  siteId?: string | null
  taskNo?: string | null
  taskType?: VehicleTaskType | string | null
  taskName?: string | null
  taskDescription?: string | null
  vehicleId?: string | null
  driverId?: string | null
  requestedBy?: string | null
  requestedAt?: string | null
  plannedStartAt?: string | null
  plannedEndAt?: string | null
  startLocationId?: string | null
  endLocationId?: string | null
  taskStatus?: VehicleTaskStatus | string | null
  confirmedBy?: string | null
  confirmedAt?: string | null
  remark?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface VehicleTaskUpsertPayload {
  companyId: Id
  siteId: Id
  taskType: VehicleTaskType
  taskName: string
  taskDescription?: string | null
  vehicleId?: Id | null
  driverId?: Id | null
  plannedStartAt?: string | null
  plannedEndAt?: string | null
  startLocationId?: Id | null
  endLocationId?: Id | null
  remark?: string | null
}

export interface VehicleTaskAssignPayload {
  companyId: Id
  vehicleId: Id
  driverId?: Id | null
}

export const TASK_TYPE_OPTIONS: Array<{ value: VehicleTaskType; label: string }> = [
  { value: 'LOGISTICS', label: '物流运输' },
  { value: 'TRANSFER', label: '内部调拨' },
  { value: 'PRODUCTION_SUPPORT', label: '生产支持' },
  { value: 'OTHER', label: '其他' }
]

export const TASK_STATUS_OPTIONS: Array<{ value: VehicleTaskStatus; label: string }> = [
  { value: 'REGISTERED', label: '已登记' },
  { value: 'ASSIGNED', label: '已派车' },
  { value: 'IN_PROGRESS', label: '执行中' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'CANCELLED', label: '已取消' }
]

export function taskTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = TASK_TYPE_OPTIONS.find(
    (item: { value: string; label: string }) => item.value === value
  )
  return found ? found.label : value
}

export function taskStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = TASK_STATUS_OPTIONS.find(
    (item: { value: string; label: string }) => item.value === value
  )
  return found ? found.label : value
}

export function taskStatusTagType(value?: string | null): TagType {
  if (value === 'REGISTERED') return 'info'
  if (value === 'ASSIGNED') return 'warning'
  if (value === 'IN_PROGRESS') return 'warning'
  if (value === 'COMPLETED') return 'success'
  if (value === 'CANCELLED') return 'danger'
  return 'info'
}
