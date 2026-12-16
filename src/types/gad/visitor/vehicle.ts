/**
 * GAD-05 访客管理 - 车辆登记类型（对齐后端 `/gad/visitor/vehicle` 合同）。
 *
 * 口径：
 * - ID 一律 string；入场/离场时间缺省由后端取当前时间，前端不强制填写；
 * - vehicleStatus 状态机由后端强校验，前端仅按状态 + 权限码显隐动作按钮。
 */

export type Id = string

/** 车辆状态 */
export type VehicleStatus = 'REGISTERED' | 'ENTERED' | 'PARKED' | 'EXITED' | 'ABNORMAL'

/** 登记来源 */
export type VehicleRecordSource = 'MANUAL' | 'GATE_SYSTEM'

/** 停车记录状态 */
export type VehicleParkingStatus = 'PARKED' | 'DEPARTED' | 'ABNORMAL'

/** 停车记录（详情 parkingRecords） */
export interface VehicleParkingRecordVO {
  id: Id
  visitorVehicleId?: Id
  parkingLocationId?: Id
  parkingSpace?: string
  parkedAt?: string
  departedAt?: string
  parkingStatus?: VehicleParkingStatus
  recordedBy?: string
  remark?: string
}

/** 与后端 `VehicleVO` 字段一一对应 */
export interface VehicleVO {
  id: Id
  companyId: Id
  checkinId: Id
  vehiclePlate: string
  vehicleType?: string
  vehicleBrand?: string
  vehicleColor?: string
  driverName?: string
  driverMobile?: string
  parkingRequired?: boolean
  parkingLocationId?: Id
  parkingSpace?: string
  entryAt?: string
  exitAt?: string
  recordSource?: VehicleRecordSource | string
  vehicleStatus: VehicleStatus
  remark?: string
  createdBy?: string
  createdAt?: string
  updatedBy?: string
  updatedAt?: string
  version?: number
  parkingRecords?: VehicleParkingRecordVO[]
}

/** 登记车辆请求体（POST `/gad/visitor/vehicle`） */
export interface VehicleCreatePayload {
  companyId: Id
  checkinId: Id
  vehiclePlate: string
  vehicleType?: string
  vehicleBrand?: string
  vehicleColor?: string
  driverName?: string
  driverMobile?: string
  parkingRequired: boolean
  parkingLocationId?: Id
  parkingSpace?: string
  recordSource: VehicleRecordSource
  remark?: string
}

/** 入场（POST `/{id}/entry`，query 参数；entryAt 可选，缺省取当前） */
export interface VehicleEntryParams {
  companyId: Id
  version: number
  entryAt?: string
}

/** 离场（POST `/{id}/exit`，query 参数；exitAt 可选，缺省取当前） */
export interface VehicleExitParams {
  companyId: Id
  version: number
  exitAt?: string
}

/** 登记停车（POST `/{id}/parking`，body） */
export interface VehicleParkingPayload {
  companyId: Id
  version: number
  parkingLocationId: Id
  parkingSpace?: string
}

export interface VehicleQueryParams {
  companyId: Id
  checkinId?: Id
  keyword?: string
  vehicleStatus?: string
  pageNum: number
  pageSize: number
}

export interface VehiclePage {
  rows: VehicleVO[]
  total: number
}

// ---------------------------------------------------------------- 展示口径

export const VEHICLE_STATUS_LABELS: Record<VehicleStatus, string> = {
  REGISTERED: '已登记',
  ENTERED: '已入场',
  PARKED: '已停放',
  EXITED: '已离场',
  ABNORMAL: '异常'
}

export const VEHICLE_RECORD_SOURCE_LABELS: Record<VehicleRecordSource, string> = {
  MANUAL: '手工',
  GATE_SYSTEM: '道闸系统'
}

export const VEHICLE_PARKING_STATUS_LABELS: Record<VehicleParkingStatus, string> = {
  PARKED: '停放中',
  DEPARTED: '已驶离',
  ABNORMAL: '异常'
}
