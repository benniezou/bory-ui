import type { BaseEntity, PageDomain } from '../../../common'

/** 资产变更记录（表 asset_change_record） */
export interface AssetChangeRecord extends BaseEntity {
  id?: string
  /** 变更单号（编码中心 ASSET_CHANGE 发号） */
  changeNo?: string
  assetId?: string
  /** 资产编号快照 */
  assetCode?: string
  /** 资产名称快照 */
  assetName?: string
  /** 变更类型：字典 erp_asset_change_type */
  changeType?: string
  beforeDeptId?: string
  beforeDeptName?: string
  afterDeptId?: string
  afterDeptName?: string
  beforeCustodianId?: string
  beforeCustodianName?: string
  afterCustodianId?: string
  afterCustodianName?: string
  beforeSiteId?: string
  beforeSiteName?: string
  afterSiteId?: string
  afterSiteName?: string
  /** 变更原因 */
  changeReason?: string
  /** 变更前状态（仅台账可读性，不落库） */
  beforeStatus?: string
  /** 变更后状态（仅台账可读性，不落库） */
  afterStatus?: string
}

/** 变更登记入参 */
export interface AssetChangeForm {
  assetId?: string
  /** ALLOCATE/TRANSFER/RETURN/STATUS_CHANGE */
  changeType?: string
  beforeDeptId?: string
  afterDeptId?: string
  /** 仅 ALLOCATE 使用 */
  afterCustodianId?: string
  afterSiteId?: string
  /** 仅 STATUS_CHANGE 使用（IDLE/IN_USE） */
  afterStatus?: string
  changeReason?: string
}

/** 变更记录查询参数 */
export interface AssetChangeQuery extends PageDomain, Partial<AssetChangeRecord> {}
