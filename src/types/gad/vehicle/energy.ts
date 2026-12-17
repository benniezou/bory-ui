import type { TagType } from '@/utils/gad/common/display'

/** GAD-08 车辆能源补给记录类型定义（对应 /gad/vehicle/energy）。 */

export type Id = string | number

export type EnergyType = 'GASOLINE' | 'DIESEL' | 'ELECTRIC' | 'HYBRID' | 'LPG' | 'OTHER'

export type EnergySourceType = 'MANUAL' | 'CARD' | 'API' | 'IMPORT'

export type EnergyRecordStatus = 'DRAFT' | 'CONFIRMED' | 'REVERSED'

export interface EnergyOption<T extends string> {
  value: T
  label: string
}

export const ENERGY_TYPE_OPTIONS: ReadonlyArray<EnergyOption<EnergyType>> = [
  { value: 'GASOLINE', label: '汽油' },
  { value: 'DIESEL', label: '柴油' },
  { value: 'ELECTRIC', label: '电' },
  { value: 'HYBRID', label: '混动' },
  { value: 'LPG', label: 'LPG' },
  { value: 'OTHER', label: '其他' }
]

export const ENERGY_TYPE_LABELS: Readonly<Record<EnergyType, string>> = {
  GASOLINE: '汽油',
  DIESEL: '柴油',
  ELECTRIC: '电',
  HYBRID: '混动',
  LPG: 'LPG',
  OTHER: '其他'
}

export const ENERGY_SOURCE_TYPE_OPTIONS: ReadonlyArray<EnergyOption<EnergySourceType>> = [
  { value: 'MANUAL', label: '手工' },
  { value: 'CARD', label: '能源卡' },
  { value: 'API', label: '接口' },
  { value: 'IMPORT', label: '导入' }
]

export const ENERGY_SOURCE_TYPE_LABELS: Readonly<Record<EnergySourceType, string>> = {
  MANUAL: '手工',
  CARD: '能源卡',
  API: '接口',
  IMPORT: '导入'
}

export const ENERGY_RECORD_STATUS_OPTIONS: ReadonlyArray<EnergyOption<EnergyRecordStatus>> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'CONFIRMED', label: '已确认' },
  { value: 'REVERSED', label: '已冲销' }
]

export const ENERGY_RECORD_STATUS_LABELS: Readonly<Record<EnergyRecordStatus, string>> = {
  DRAFT: '草稿',
  CONFIRMED: '已确认',
  REVERSED: '已冲销'
}

export const ENERGY_CREATABLE_STATUS_OPTIONS: ReadonlyArray<EnergyOption<EnergyRecordStatus>> = [
  { value: 'DRAFT', label: '草稿' },
  { value: 'CONFIRMED', label: '已确认' }
]

export function energyTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return ENERGY_TYPE_LABELS[value as EnergyType] ?? value
}

export function energySourceTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return ENERGY_SOURCE_TYPE_LABELS[value as EnergySourceType] ?? value
}

export function energyRecordStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return ENERGY_RECORD_STATUS_LABELS[value as EnergyRecordStatus] ?? value
}

export function energyRecordStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'DRAFT':
      return 'warning'
    case 'CONFIRMED':
      return 'success'
    case 'REVERSED':
      return 'danger'
    default:
      return 'info'
  }
}

export interface VehicleEnergyQuery {
  companyId: Id
  siteId?: string
  vehicleId?: string
  energyType?: EnergyType
  sourceType?: EnergySourceType
  recordStatus?: EnergyRecordStatus
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface VehicleEnergyVO {
  id: string
  companyId: string
  siteId: string
  vehicleId: string
  energyRecordNo: string | null
  energyType: string | null
  supplyAt: string | null
  supplierId: string | null
  supplierName: string | null
  quantity: string | null
  unitCode: string | null
  unitPrice: string | null
  totalAmount: string | null
  currencyCode: string | null
  mileageReading: string | null
  operatingHours: string | null
  energyCardNo: string | null
  externalTransactionNo: string | null
  sourceType: string | null
  recordStatus: string | null
  remark: string | null
  recordedBy: string | null
  createdAt: string | null
}

export interface VehicleEnergyUpsertPayload {
  companyId: Id
  siteId: string
  vehicleId: string
  energyType: EnergyType
  supplyAt: string
  supplierId?: string | null
  supplierName?: string | null
  quantity: number
  unitCode?: string | null
  unitPrice?: number | null
  totalAmount: number
  currencyCode: string
  mileageReading?: number | null
  operatingHours?: number | null
  energyCardNo?: string | null
  externalTransactionNo?: string | null
  sourceType: EnergySourceType
  recordStatus?: EnergyRecordStatus | null
  remark?: string | null
}
