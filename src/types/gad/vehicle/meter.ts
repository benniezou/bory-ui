import type { TagType } from '@/utils/gad/common/display'

export type Id = string

export type MeterRecordType =
  | 'DEPARTURE'
  | 'RETURN'
  | 'PERIODIC'
  | 'MAINTENANCE'
  | 'IMPORT'
  | 'CORRECTION'

export type MeterSourceType = 'MANUAL' | 'TRIP' | 'DEVICE' | 'IMPORT'

export interface MeterQuery {
  pageNum: number
  pageSize: number
  companyId?: string
  siteId?: string
  vehicleId?: string
  recordType?: string
  sourceType?: string
  keyword?: string
}

export interface MeterVO {
  id: Id
  companyId?: string | null
  siteId?: string | null
  vehicleId?: string | null
  tripId?: string | null
  recordNo?: string | null
  recordType?: MeterRecordType | string | null
  recordedAt?: string | null
  mileageValue?: number | string | null
  operatingHoursValue?: number | string | null
  mileageDelta?: number | string | null
  operatingHoursDelta?: number | string | null
  sourceType?: MeterSourceType | string | null
  sourceReference?: string | null
  correctionReason?: string | null
  recordedBy?: string | null
  confirmedBy?: string | null
  confirmedAt?: string | null
  createdAt?: string | null
}

export interface MeterCreatePayload {
  companyId: Id
  siteId: Id
  vehicleId: Id
  tripId?: Id | null
  recordType: MeterRecordType
  recordedAt: string
  mileageValue?: number | null
  operatingHoursValue?: number | null
  sourceType?: MeterSourceType
  sourceReference?: string | null
  correctionReason?: string | null
}

export const METER_RECORD_TYPE_OPTIONS: Array<{ value: MeterRecordType; label: string }> = [
  { value: 'DEPARTURE', label: '出车' },
  { value: 'RETURN', label: '收车' },
  { value: 'PERIODIC', label: '周期抄表' },
  { value: 'MAINTENANCE', label: '维保抄表' },
  { value: 'IMPORT', label: '导入' },
  { value: 'CORRECTION', label: '修正' }
]

export const METER_MANUAL_RECORD_TYPE_OPTIONS: Array<{
  value: MeterRecordType
  label: string
}> = [
  { value: 'PERIODIC', label: '周期抄表' },
  { value: 'MAINTENANCE', label: '维保抄表' },
  { value: 'IMPORT', label: '导入' },
  { value: 'CORRECTION', label: '修正' }
]

export const METER_SOURCE_TYPE_OPTIONS: Array<{ value: MeterSourceType; label: string }> = [
  { value: 'MANUAL', label: '手工' },
  { value: 'TRIP', label: '行程联动' },
  { value: 'DEVICE', label: '设备采集' },
  { value: 'IMPORT', label: '导入' }
]

export function meterRecordTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = METER_RECORD_TYPE_OPTIONS.find(
    (item: { value: string; label: string }) => item.value === value
  )
  return found ? found.label : value
}

export function meterRecordTypeTagType(value?: string | null): TagType {
  if (value === 'DEPARTURE') return 'warning'
  if (value === 'RETURN') return 'success'
  if (value === 'MAINTENANCE') return 'warning'
  if (value === 'CORRECTION') return 'danger'
  return 'info'
}

export function meterSourceTypeLabel(value?: string | null): string {
  if (!value) return '—'
  const found = METER_SOURCE_TYPE_OPTIONS.find(
    (item: { value: string; label: string }) => item.value === value
  )
  return found ? found.label : value
}
