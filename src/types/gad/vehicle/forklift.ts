import type { TagType } from '@/utils/gad/common/display'

export type Id = string

export type ForkliftOperationStatus = 'IN_PROGRESS' | 'COMPLETED' | 'ABNORMAL' | 'CANCELLED'

export interface ForkliftOperationQuery {
  pageNum: number
  pageSize: number
  companyId?: string
  siteId?: string
  vehicleId?: string
  operatorDriverId?: string
  operationStatus?: string
  abnormalFlag?: string
  dateFrom?: string
  dateTo?: string
  keyword?: string
}

export interface ForkliftOperationVO {
  id: Id
  companyId?: string | null
  siteId?: string | null
  operationNo?: string | null
  vehicleId?: string | null
  operatorDriverId?: string | null
  taskId?: string | null
  operationDate?: string | null
  startAt?: string | null
  endAt?: string | null
  startOperatingHours?: number | string | null
  endOperatingHours?: number | string | null
  operatingHoursUsed?: number | string | null
  workLocationId?: string | null
  workDescription?: string | null
  operationStatus?: ForkliftOperationStatus | string | null
  abnormalFlag?: number | null
  abnormalDescription?: string | null
  recordedBy?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface ForkliftOperationCreatePayload {
  companyId: Id
  siteId: Id
  vehicleId: Id
  operatorDriverId: Id
  taskId?: Id | null
  operationDate: string
  startAt: string
  startOperatingHours: number
  workLocationId?: Id | null
  workDescription?: string | null
}

export interface ForkliftOperationCompletePayload {
  companyId: Id
  endAt?: string | null
  endOperatingHours: number
  workLocationId?: Id | null
  workDescription?: string | null
  abnormalFlag?: 0 | 1
  abnormalDescription?: string | null
}

export interface ForkliftOperationAbnormalPayload {
  companyId: Id
  abnormalDescription: string
}

export interface ForkliftOperationCancelPayload {
  companyId: Id
  reason?: string | null
  comment?: string | null
  remark?: string | null
}

export const FORKLIFT_STATUS_OPTIONS: Array<{ value: ForkliftOperationStatus; label: string }> = [
  { value: 'IN_PROGRESS', label: '进行中' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'ABNORMAL', label: '异常' },
  { value: 'CANCELLED', label: '已取消' }
]

export const ABNORMAL_FLAG_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '0', label: '正常' },
  { value: '1', label: '异常' }
]

export function forkliftStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = FORKLIFT_STATUS_OPTIONS.find(
    (item: { value: string; label: string }) => item.value === value
  )
  return found ? found.label : value
}

export function forkliftStatusTagType(value?: string | null): TagType {
  if (value === 'IN_PROGRESS') return 'warning'
  if (value === 'COMPLETED') return 'success'
  if (value === 'ABNORMAL') return 'danger'
  if (value === 'CANCELLED') return 'info'
  return 'info'
}

export function abnormalFlagLabel(value?: number | string | null): string {
  if (value === null || value === undefined || value === '') return '—'
  return String(value) === '1' ? '异常' : '正常'
}

export function abnormalFlagTagType(value?: number | string | null): TagType {
  if (value === null || value === undefined || value === '') return 'info'
  return String(value) === '1' ? 'danger' : 'success'
}
