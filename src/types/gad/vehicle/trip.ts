import type { TagType } from '@/utils/gad/common/display'

export type Id = string

export type TripType = 'OFFICIAL' | 'LOGISTICS' | 'PLANT' | 'FORKLIFT' | 'SELF_USE'

export type TripStatus =
  | 'PREPARED'
  | 'DEPARTED'
  | 'RETURNED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'ABNORMAL'

export type TripStopType = 'START' | 'DESTINATION' | 'LOADING' | 'UNLOADING' | 'STOP' | 'OTHER'

export interface TripQuery {
  pageNum: number
  pageSize: number
  companyId?: string
  siteId?: string
  vehicleId?: string
  driverId?: string
  dispatchId?: string
  taskId?: string
  applicationId?: string
  tripType?: string
  tripStatus?: string
  keyword?: string
}

export interface TripVO {
  id: Id
  companyId?: string | null
  siteId?: string | null
  tripNo?: string | null
  dispatchId?: string | null
  taskId?: string | null
  applicationId?: string | null
  vehicleId?: string | null
  driverId?: string | null
  tripType?: TripType | string | null
  tripStatus?: TripStatus | string | null
  plannedDepartureAt?: string | null
  actualDepartureAt?: string | null
  actualReturnAt?: string | null
  departureLocationId?: string | null
  returnLocationId?: string | null
  departureMileage?: number | string | null
  returnMileage?: number | string | null
  mileageDistance?: number | string | null
  departureOperatingHours?: number | string | null
  returnOperatingHours?: number | string | null
  operatingHoursUsed?: number | string | null
  departureOperator?: string | null
  returnOperator?: string | null
  departureRemark?: string | null
  returnRemark?: string | null
  abnormalFlag?: number | null
  abnormalDescription?: string | null
  version?: number | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface TripStopVO {
  id: Id
  tripId?: string | null
  stopSequence?: number | null
  stopType?: TripStopType | string | null
  locationId?: string | null
  addressSnapshot?: string | null
  plannedArrivalAt?: string | null
  actualArrivalAt?: string | null
  plannedDepartureAt?: string | null
  actualDepartureAt?: string | null
  stopDescription?: string | null
  createdAt?: string | null
}

export interface TripDetailVO extends TripVO {
  stops?: TripStopVO[]
}

export interface TripUpsertPayload {
  companyId: Id
  siteId: Id
  dispatchId?: Id | null
  taskId?: Id | null
  applicationId?: Id | null
  vehicleId: Id
  driverId?: Id | null
  tripType: TripType
  plannedDepartureAt?: string | null
}

export interface TripStopInput {
  stopSequence: number
  stopType: TripStopType
  locationId?: Id | null
  addressSnapshot?: string | null
  plannedArrivalAt?: string | null
  actualArrivalAt?: string | null
  plannedDepartureAt?: string | null
  actualDepartureAt?: string | null
  stopDescription?: string | null
}

export interface TripDepartPayload {
  companyId: Id
  actualDepartureAt?: string | null
  departureMileage?: number | null
  departureOperatingHours?: number | null
  departureLocationId?: Id | null
  departureRemark?: string | null
}

export interface TripReturnPayload {
  companyId: Id
  actualReturnAt?: string | null
  returnMileage?: number | null
  returnOperatingHours?: number | null
  returnLocationId?: Id | null
  returnRemark?: string | null
  abnormalFlag?: 0 | 1
  abnormalDescription?: string | null
}

export const TRIP_TYPE_OPTIONS: Array<{ value: TripType; label: string }> = [
  { value: 'OFFICIAL', label: '公务用车' },
  { value: 'LOGISTICS', label: '物流运输' },
  { value: 'PLANT', label: '厂内用车' },
  { value: 'FORKLIFT', label: '叉车作业' },
  { value: 'SELF_USE', label: '私车公用' }
]

export const TRIP_STATUS_OPTIONS: Array<{ value: TripStatus; label: string }> = [
  { value: 'PREPARED', label: '已准备' },
  { value: 'DEPARTED', label: '已出发' },
  { value: 'RETURNED', label: '已收车' },
  { value: 'COMPLETED', label: '已完成' },
  { value: 'CANCELLED', label: '已取消' },
  { value: 'ABNORMAL', label: '异常' }
]

export const TRIP_STOP_TYPE_OPTIONS: Array<{ value: TripStopType; label: string }> = [
  { value: 'START', label: '起点' },
  { value: 'DESTINATION', label: '目的地' },
  { value: 'LOADING', label: '装货点' },
  { value: 'UNLOADING', label: '卸货点' },
  { value: 'STOP', label: '途经点' },
  { value: 'OTHER', label: '其他' }
]

export const TRIP_ABNORMAL_FLAG_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '0', label: '正常' },
  { value: '1', label: '异常' }
]

export function tripTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = TRIP_TYPE_OPTIONS.find(
    (item: { value: string; label: string }) => item.value === value
  )
  return found ? found.label : value
}

export function tripStatusLabel(value?: string | null): string {
  if (!value) return '—'
  const found = TRIP_STATUS_OPTIONS.find(
    (item: { value: string; label: string }) => item.value === value
  )
  return found ? found.label : value
}

export function tripStatusTagType(value?: string | null): TagType {
  if (value === 'PREPARED') return 'info'
  if (value === 'DEPARTED') return 'warning'
  if (value === 'RETURNED') return 'warning'
  if (value === 'COMPLETED') return 'success'
  if (value === 'CANCELLED') return 'danger'
  if (value === 'ABNORMAL') return 'danger'
  return 'info'
}

export function tripStopTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = TRIP_STOP_TYPE_OPTIONS.find(
    (item: { value: string; label: string }) => item.value === value
  )
  return found ? found.label : value
}

export function tripAbnormalFlagLabel(value?: number | string | null): string {
  if (value === null || value === undefined || value === '') return '—'
  return String(value) === '1' ? '异常' : '正常'
}

export function tripAbnormalFlagTagType(value?: number | string | null): TagType {
  if (value === null || value === undefined || value === '') return 'info'
  return String(value) === '1' ? 'danger' : 'success'
}
