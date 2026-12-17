import type { TagType } from '@/utils/gad/common/display'

/** GAD-08 车辆事故记录类型定义（对应 /gad/vehicle/accident）。 */

export type Id = string | number

export type AccidentType = 'COLLISION' | 'PROPERTY_DAMAGE' | 'INJURY' | 'OTHER'

export type AccidentSeverityLevel = 'MINOR' | 'MODERATE' | 'MAJOR' | 'CRITICAL'

export type AccidentResponsibilityType = 'DRIVER' | 'COMPANY' | 'SHARED' | 'THIRD_PARTY' | 'UNKNOWN'

export type AccidentHandlingStatus = 'REPORTED' | 'INVESTIGATING' | 'PROCESSING' | 'RESOLVED' | 'CLOSED'

export interface AccidentOption<T extends string> {
  value: T
  label: string
}

export const ACCIDENT_TYPE_OPTIONS: ReadonlyArray<AccidentOption<AccidentType>> = [
  { value: 'COLLISION', label: '碰撞事故' },
  { value: 'PROPERTY_DAMAGE', label: '财产损失' },
  { value: 'INJURY', label: '人员伤害' },
  { value: 'OTHER', label: '其他' }
]

export const ACCIDENT_TYPE_LABELS: Readonly<Record<AccidentType, string>> = {
  COLLISION: '碰撞事故',
  PROPERTY_DAMAGE: '财产损失',
  INJURY: '人员伤害',
  OTHER: '其他'
}

export const ACCIDENT_SEVERITY_OPTIONS: ReadonlyArray<AccidentOption<AccidentSeverityLevel>> = [
  { value: 'MINOR', label: '轻微' },
  { value: 'MODERATE', label: '一般' },
  { value: 'MAJOR', label: '重大' },
  { value: 'CRITICAL', label: '特别重大' }
]

export const ACCIDENT_SEVERITY_LABELS: Readonly<Record<AccidentSeverityLevel, string>> = {
  MINOR: '轻微',
  MODERATE: '一般',
  MAJOR: '重大',
  CRITICAL: '特别重大'
}

export const ACCIDENT_RESPONSIBILITY_OPTIONS: ReadonlyArray<AccidentOption<AccidentResponsibilityType>> = [
  { value: 'DRIVER', label: '驾驶员责任' },
  { value: 'COMPANY', label: '公司责任' },
  { value: 'SHARED', label: '双方责任' },
  { value: 'THIRD_PARTY', label: '第三方责任' },
  { value: 'UNKNOWN', label: '待认定' }
]

export const ACCIDENT_RESPONSIBILITY_LABELS: Readonly<Record<AccidentResponsibilityType, string>> = {
  DRIVER: '驾驶员责任',
  COMPANY: '公司责任',
  SHARED: '双方责任',
  THIRD_PARTY: '第三方责任',
  UNKNOWN: '待认定'
}

export const ACCIDENT_STATUS_OPTIONS: ReadonlyArray<AccidentOption<AccidentHandlingStatus>> = [
  { value: 'REPORTED', label: '已报告' },
  { value: 'INVESTIGATING', label: '调查中' },
  { value: 'PROCESSING', label: '处理中' },
  { value: 'RESOLVED', label: '已解决' },
  { value: 'CLOSED', label: '已结案' }
]

export const ACCIDENT_STATUS_LABELS: Readonly<Record<AccidentHandlingStatus, string>> = {
  REPORTED: '已报告',
  INVESTIGATING: '调查中',
  PROCESSING: '处理中',
  RESOLVED: '已解决',
  CLOSED: '已结案'
}

export function accidentTypeLabel(value?: string | null): string {
  if (!value) return '—'
  return ACCIDENT_TYPE_LABELS[value as AccidentType] ?? value
}

export function accidentSeverityLabel(value?: string | null): string {
  if (!value) return '—'
  return ACCIDENT_SEVERITY_LABELS[value as AccidentSeverityLevel] ?? value
}

export function accidentSeverityTagType(value?: string | null): TagType {
  switch (value) {
    case 'MINOR':
      return 'info'
    case 'MODERATE':
      return 'warning'
    case 'MAJOR':
      return 'danger'
    case 'CRITICAL':
      return 'danger'
    default:
      return 'info'
  }
}

export function accidentResponsibilityLabel(value?: string | null): string {
  if (!value) return '—'
  return ACCIDENT_RESPONSIBILITY_LABELS[value as AccidentResponsibilityType] ?? value
}

export function accidentStatusLabel(value?: string | null): string {
  if (!value) return '—'
  return ACCIDENT_STATUS_LABELS[value as AccidentHandlingStatus] ?? value
}

export function accidentStatusTagType(value?: string | null): TagType {
  switch (value) {
    case 'REPORTED':
      return 'danger'
    case 'INVESTIGATING':
      return 'warning'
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

export interface VehicleAccidentQuery {
  companyId: Id
  siteId?: string
  vehicleId?: string
  driverId?: string
  handlingStatus?: AccidentHandlingStatus
  accidentType?: AccidentType
  severityLevel?: AccidentSeverityLevel
  keyword?: string
  pageNum: number
  pageSize: number
}

export interface VehicleAccidentVO {
  id: string
  companyId: string
  siteId: string
  accidentNo: string | null
  vehicleId: string
  driverId: string | null
  tripId: string | null
  accidentAt: string | null
  accidentLocation: string | null
  accidentType: string | null
  severityLevel: string | null
  accidentDescription: string | null
  injuryDescription: string | null
  propertyLossAmount: string | null
  currencyCode: string | null
  responsibilityType: string | null
  handlingStatus: string | null
  investigationResult: string | null
  correctiveAction: string | null
  handledBy: string | null
  closedAt: string | null
  fileRelationId: string | null
  remark: string | null
  reportedBy: string | null
  reportedAt: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface VehicleAccidentUpsertPayload {
  companyId: Id
  siteId: string
  vehicleId: string
  driverId?: string | null
  tripId?: string | null
  accidentAt: string
  accidentLocation?: string | null
  accidentType: AccidentType
  severityLevel: AccidentSeverityLevel
  accidentDescription: string
  injuryDescription?: string | null
  propertyLossAmount?: number | null
  currencyCode?: string | null
  responsibilityType?: AccidentResponsibilityType | null
  fileRelationId?: string | null
  remark?: string | null
}

export interface VehicleAccidentActionPayload {
  companyId: Id
  reason?: string | null
}

export interface VehicleAccidentResolvePayload {
  companyId: Id
  investigationResult?: string | null
  correctiveAction?: string | null
  reason?: string | null
}
