/**
 * GAD-08 车辆管理 —— 前端类型定义。
 *
 * 【铁律】本文件中每个字段名，必须能在
 *  02-DDL/GAD-08-第01批-车辆基础与驾驶员-定稿-V1.0.sql
 * 里找到同名的下划线列（camelCase ↔ snake_case 一一对应）。
 * 对不上就是错的，跑 03-代码/_verify_gad08_fields.ps1 会直接报出来。
 *
 * 刻意不定义的字段（DDL 里没有，或不该由前端写）：
 *  - current_uk        生成列，只读且不返回
 *  - currentMileageKm / currentWorkHours / lastMeterRecordId
 *                      由计量流水回写，前端只读、提交时会被后端丢弃
 */

/** 车辆性质。四值，不含 NEW_ENERGY（那是能源类型）。 */
export type VehicleNature = 'PASSENGER' | 'CARGO' | 'SPECIAL' | 'EQUIPMENT'

/** 车辆用途。五值，08.06/08.09/08.10 三条流程靠它区分。 */
export type VehicleUsage = 'OFFICIAL' | 'LOGISTICS' | 'PLANT' | 'FORKLIFT' | 'OTHER'

/** 车辆主状态。只有三值；可用性由后端视图现算，不在这个枚举里。 */
export type VehicleStatus = 'NORMAL' | 'LOCKED' | 'SCRAPPED'

export type FuelType = 'GASOLINE' | 'DIESEL' | 'HYBRID' | 'PURE_EV' | 'LPG_CNG'

export type DriverType = 'FULL_TIME' | 'PART_TIME' | 'EXTERNAL'

export type DriverStatus = 'ACTIVE' | 'SUSPENDED' | 'RESIGNED' | 'BLACKLISTED'

/** 资格状态。只有两值；EXPIRING / EXPIRED 由 expireDate 算，不落库也不返回。 */
export type QualStatus = 'ACTIVE' | 'REVOKED'

export type QualType = 'DRIVING_LICENSE' | 'FORKLIFT_CERT' | 'DANGEROUS_GOODS_CERT' | 'OTHER'

export type SourceType =
  | 'PURCHASE'
  | 'FINANCE_LEASE'
  | 'OPERATING_LEASE'
  | 'SHORT_RENT'
  | 'LOANED'
  | 'SELF_BUILT'

/** 公共审计字段。历史表只有 createBy + changedAt，没有后两个。 */
export interface GadAuditFields {
  createBy?: number | null
  createTime?: string | null
  updateBy?: number | null
  updateTime?: string | null
}

export interface GadStdFields extends GadAuditFields {
  remark?: string | null
  versionNo?: number
  delFlag?: string
}

/** gad_vehicle_category */
export interface VehicleCategory extends GadStdFields {
  id?: number
  companyId: number
  parentId: number
  categoryCode: string
  categoryName: string
  vehicleNature: VehicleNature
  vehicleUsage: VehicleUsage
  requireDriver: number
  trackMileage: number
  trackWorkHours: number
  requireDailyCheck: number
  defaultMaintenanceKm?: string | null
  defaultMaintenanceDays?: number | null
  sortOrder: number
  status: 'ACTIVE' | 'DISABLED'
}

/** gad_vehicle */
export interface Vehicle extends GadStdFields {
  id?: number
  companyId: number
  categoryId: number
  factoryOrgId?: number | null
  deptId?: number | null
  locationId?: number | null
  assetId?: number | null
  vehicleCode: string
  vehicleName: string
  /** 厂内车辆 / 叉车可空，不要填假牌照 */
  plateNo?: string | null
  vin?: string | null
  engineNo?: string | null
  brandName?: string | null
  modelName?: string | null
  fuelType: FuelType
  seatCount: number
  maxLoadKg?: string | null
  color?: string | null
  primaryDriverId?: number | null
  currentMileageKm?: string | null
  currentWorkHours?: string | null
  lastMeterRecordId?: number | null
  etcCardNo?: string | null
  fuelCardNo?: string | null
  vehicleStatus?: VehicleStatus
}

/** gad_vehicle_source */
export interface VehicleSource extends GadStdFields {
  id?: number
  companyId: number
  vehicleId: number
  sourceNo: string
  sourceType: SourceType
  supplierId?: number | null
  supplierName?: string | null
  contractId?: number | null
  effectiveFrom: string
  effectiveTo?: string | null
  isCurrent: number
}

/** gad_vehicle_status_history —— 追加式，无 update_by / del_flag 列 */
export interface VehicleStatusHistory {
  id?: number
  companyId: number
  vehicleId: number
  fromStatus?: VehicleStatus | null
  toStatus: VehicleStatus
  changeReason: string
  sourceDocType?: string | null
  sourceDocId?: number | null
  mileageAtChange?: string | null
  operatorId?: number | null
  operatorName?: string | null
  idempotencyKey?: string
  createBy?: number | null
  changedAt?: string | null
}

/** gad_vehicle_driver */
export interface VehicleDriver extends GadStdFields {
  id?: number
  companyId: number
  driverCode: string
  driverName: string
  driverType: DriverType
  employeeId?: number | null
  deptId?: number | null
  mobile?: string | null
  mobileMasked?: string | null
  idCardHash?: string | null
  idCardMasked?: string | null
  driverStatus: DriverStatus
}

/** gad_vehicle_driver_qualification */
export interface VehicleDriverQualification extends GadStdFields {
  id?: number
  companyId: number
  driverId: number
  qualCode: string
  qualType: QualType
  permittedClasses: string
  issuingAuthority?: string | null
  issueDate?: string | null
  effectiveDate: string
  expireDate: string
  qualStatus: QualStatus
  fileRelationId?: number | null
}

/** gad_vehicle_driver_qualification_history —— 追加式 */
export interface VehicleDriverQualificationHistory {
  id?: number
  companyId: number
  driverId: number
  qualificationId: number
  changeType: string
  beforeQualCode?: string | null
  afterQualCode?: string | null
  beforePermittedClasses?: string | null
  afterPermittedClasses?: string | null
  beforeEffectiveDate?: string | null
  afterEffectiveDate?: string | null
  beforeExpireDate?: string | null
  afterExpireDate?: string | null
  beforeStatus?: string | null
  afterStatus?: string | null
  changeReason?: string | null
  operatorId?: number | null
  operatorName?: string | null
  idempotencyKey?: string
  createBy?: number | null
  changedAt?: string | null
}

/** 分类下拉项（少字段版本，供选择器） */
export interface VehicleCategoryOption {
  id: number
  categoryName: string
  vehicleNature: VehicleNature
  vehicleUsage: VehicleUsage
  parentId: number
}
