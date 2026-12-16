import type { BaseEntity, PageDomain } from '../../../common'

/** 资产报废记录（表 asset_scrap_record） */
export interface AssetScrapRecord extends BaseEntity {
  id?: string
  /** 报废单号（编码中心 ASSET_SCRAP 发号） */
  scrapNo?: string
  assetId?: string
  /** 资产编号快照 */
  assetCode?: string
  /** 资产名称快照 */
  assetName?: string
  /** 报废日期 */
  scrapDate?: string
  /** 报废原因 */
  scrapReason?: string
  /** 报废时净值快照 */
  netValueAtScrap?: number
  /** 残值收入 */
  salvageIncome?: number
  /** 审批状态：字典 erp_asset_scrap_approval */
  approvalStatus?: string
}

/** 报废办理入参 */
export interface AssetScrapForm {
  assetId?: string
  /** 报废日期（空取业务当天） */
  scrapDate?: string
  /** 报废原因 */
  scrapReason?: string
  /** 残值收入（空按 0） */
  salvageIncome?: number
}

/** 报废记录查询参数 */
export interface AssetScrapQuery extends PageDomain, Partial<AssetScrapRecord> {}
