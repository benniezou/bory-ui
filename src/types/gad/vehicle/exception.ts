import type { TagType } from '@/utils/gad/common/display'

/** GAD-08 车辆异常及故障登记类型定义（对应 /gad/vehicle/exception）。 */

export type Id = string | number

export type ExceptionType = 'FAULT' | 'DAMAGE' | 'SAFETY' | 'OPERATION' | 'OTHER'

export type ExceptionSeverityLevel = 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL'

export type ExceptionHandlingStatus = 'OPEN' | 'PROCESSING' | 'RESOLVED' | 'CLOSED'

export type StopVehicleFlag = 0 | 1

export interface ExceptionOption<T extends string> {
  value: T
  label: string
}

export const EXCEPTION_TYPE_OPTIONS: ReadonlyArray<ExceptionOption<ExceptionType>> = [
  { value: 'FAULT', label: '故障' },
  { value: 'DAMAGE', label: '损坏' },
  { value: 'SAFETY', label: '安全隐患' },
  { value: 'OPERATION', label: '操作异常' },
  { value: 'OTHER', label: '其他' }
]

export const EXCEPTION_TYPE_LABELS: Readonly<Record<ExceptionType, string>> = {
  FAULT: '故障',
  DAMAGE: '损坏',
  SAFETY: '安全隐患',
  OPERATION: '操作异常',
  OTHER: '其他'
}

export const EXCEPTION_SEVERITY_OPTIONS: ReadonlyArray<ExceptionOption<ExceptionSeverityLevel>> = [
  { value: 'LOW', label: '低' },
  { value: 'NORMAL', label: '一般' },
  { value: 'HIGH', label: '高' },
  { value: 'CRITICAL', label: '紧急' }
]

export const EXCEPTION_SEVERITY_LABELS: Readonly<Record<ExceptionSeverityLevel, string>> = {
  LOW: '低',
  NORMAL: '一般',
  HIGH: '高',
  CRITICAL: '紧急'
}

export const EXCEPTION_STATUS_OPTIONS: ReadonlyArray<ExceptionOption<ExceptionHandlingStatus>> = [
  { value: 'OPEN', label: '待处理' },
  { value: 'PROCESSING', label: '处理中' },
  { value: 'RESOLVED', label: '已解决' },
  { value: 'CLOSED', label: '已关闭' }
]

export const EXCEPTION_STATUS_LABELS: Readonly<Record<ExceptionHandlingStatus, string>> = {
  OPEN: '待处理',
  PROCESSING: '处理中',
  RESOLVED: '已解决',
  CLOSED: '已关闭'
}

export const STOP_VEHICLE_OPTIONS: ReadonlyArray<{ value: StopVehicleFlag; label: string }> = [
  { value: 0, label: '否' },
  { value: 1, label: '是' }
]

export function exceptionTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return EXCEPTION_TYPE_LABELS[value as ExceptionType] ?? value
}

export function exceptionSeverityLabel(value?: string | null): string {
  if (!value) return '—'
  return EXCEPTION_SEVERITY_LABELS[value as ExceptionSeverityLevel] ?? value
}

export function exceptionSeverityTagType(value?: string | null): TagType {
  switch (value) {
    case 'LOW':
      return 'info'
    case 'NORMAL':
      return 'warning'
    case 'HIGH':
      return 'danger'
    case 'CRITICAL':
      return 'danger'
    default:
      return 'info'
  }
}

export function exceptionStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return EXCEPTION_STATUS_LABELS[value as ExceptionHandlingStatus] ?? value
}

export function exceptionStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'OPEN':
      return 'danger'
    case 'PROCESSING':
      return 'warning'
    case 'RESOLVED':
      return 'success'
    case 'CLOSED':
      return 'info'
    default:
      return 'info'
  }
}

export function stopVehicleLabel(value?: number | null): string {
  if (value === null || value === undefined) return '否'
  return value === 1 ? '是' : '否'
}

export interface VehicleExceptionQuery {
  companyId: Id
  siteId?: string
  vehicleId?: string
  handlingStatus?: ExceptionHandlingStatus
  exceptionType?: ExceptionType
  severityLevel?: ExceptionSeverityLevel
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface VehicleExceptionVO {
  id: string
  companyId: string
  siteId: string
  exceptionNo: string | null
  vehicleId: string
  tripId: string | null
  checkRecordId: string | null
  exceptionType: string | null
  severityLevel: string | null
  exceptionAt: string | null
  exceptionDescription: string | null
  stopVehicle: number | null
  handlingStatus: string | null
  maintenanceId: string | null
  responsibleId: string | null
  resolvedAt: string | null
  resolution: string | null
  reportedBy: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface VehicleExceptionUpsertPayload {
  companyId: Id
  siteId: string
  vehicleId: string
  tripId?: string | null
  checkRecordId?: string | null
  exceptionType: ExceptionType
  severityLevel: ExceptionSeverityLevel
  exceptionAt: string
  exceptionDescription: string
  stopVehicle: StopVehicleFlag
  maintenanceId?: string | null
}

export interface VehicleExceptionProcessPayload {
  companyId: Id
  responsibleId?: string | null
  reason?: string | null
}

export interface VehicleExceptionResolvePayload {
  companyId: Id
  resolution?: string | null
  reason?: string | null
}

export interface VehicleExceptionClosePayload {
  companyId: Id
  reason?: string | null
}
