import type { BaseEntity } from '../../../common'

/** 校准台账查询 */
export interface CalibrationQuery {
  pageNum?: number
  pageSize?: number
  equipId?: string
  equipCode?: string
  agency?: string
  /** 状态筛选：VALID/EXPIRING_SOON/EXPIRED */
  status?: string
  /** 到期日区间（yyyy-MM-dd） */
  beginNextCalDate?: string
  endNextCalDate?: string
}

/** 校准台账（表 md_equipment_calibration_record；一台设备一条有效台账） */
export interface CalibrationRecord extends BaseEntity {
  id?: string
  companyId?: string
  factoryId?: string
  plantCode?: string
  equipId?: string
  equipCode?: string
  equipName?: string
  /** 证书编号（人工填） */
  certNo?: string
  accuracyClass?: string
  /** 校准周期（月，>=1） */
  calibrationCycleMonths?: number
  lastCalDate?: string
  nextCalDate?: string
  agency?: string
  updateByName?: string
  version?: number
  /** 状态（服务端计算，瞬态）：VALID/EXPIRING_SOON/EXPIRED */
  status?: string
  /** 查询用到期日区间（瞬态） */
  beginNextCalDate?: string
  endNextCalDate?: string
}

/** 续期表单 */
export interface CalibrationRenewForm {
  lastCalDate: string
  certNo?: string
  agency?: string
  accuracyClass?: string
}
