import type { BaseEntity } from '../../../common'
import type { AssetInfo } from '../../asset/base/info'
import type { RepairRecord } from '../maintenance/repair'
import type { MaintenanceTask } from '../maintenance/maintenance'
import type { CalibrationRecord } from '../maintenance/calibration'

/** 设备档案查询 */
export interface EquipmentQuery {
  pageNum?: number
  pageSize?: number
  equipCode?: string
  /** 资产编号（来源固定资产编号快照，模糊匹配） */
  assetCode?: string
  assetName?: string
  categoryId?: string
  workshop?: string
  status?: string
}

/** 设备档案（表 md_equipment；资产来源字段只读，状态由业务联动） */
export interface Equipment extends BaseEntity {
  id?: string
  companyId?: string
  factoryId?: string
  plantCode?: string
  /** 来源资产ID（只读） */
  assetId?: string
  /** 设备编号（EQUIPMENT 编号规则生成，不等于资产编号） */
  equipCode?: string
  /** 来源资产编号快照（只读，可按它检索） */
  assetCode?: string
  /** 设备名称（=资产名称快照） */
  assetName?: string
  categoryId?: string
  categoryCode?: string
  categoryName?: string
  /** 设备类型（由分类编码前缀推导） */
  equipmentType?: string
  /** 建档来源：MANUAL/ASSET_IMPORT/ERP_SYNC */
  managementSource?: string
  modelSpec?: string
  manufacturer?: string
  serialNo?: string
  unit?: string
  enableDate?: string
  assetValue?: number
  /** 车间（运营字段） */
  workshop?: string
  /** 产线（运营字段） */
  lineName?: string
  /** 责任人（运营字段） */
  responsiblePerson?: string
  /** 设备状态：RUNNING/STANDBY/REPAIRING/MAINTENANCE/SCRAPPED */
  status?: string
  updateByName?: string
  /** 乐观锁版本（编辑必须回传） */
  version?: number
}

/** 设备详情（设备快照 + 来源资产 + 最近业务记录） */
export interface EquipmentDetail {
  equipment: Equipment
  asset?: AssetInfo
  recentRepairs?: RepairRecord[]
  recentMaintenances?: MaintenanceTask[]
  recentCalibrations?: CalibrationRecord[]
}

/** 可引入资产查询（B 门类、未报废、未引入） */
export interface ImportCandidateQuery {
  keyword?: string
  categoryId?: string
}

/** 可引入资产候选 */
export interface ImportCandidate {
  assetId: string
  assetCode: string
  assetName: string
  categoryId?: string
  categoryName?: string
  specModel?: string
  originalValue?: number
  custodianName?: string
  deptName?: string
  assetStatus?: string
}

/** 引入结果 */
export interface ImportResult {
  successCount: number
  skipCount: number
  skipped: { assetId: string; assetCode?: string; assetName?: string; reason: string }[]
}
