import type { BaseEntity, PageDomain } from '../../../common'

/** 待转固池行（表 asset_capitalization） */
export interface AssetCapitalization extends BaseEntity {
  id?: string
  companyId?: string
  /** 待转固单号（编码中心 ASSET_CAPITALIZATION 发号） */
  capitalizationNo?: string
  receiptId?: string
  receiptNo?: string
  receiptItemId?: string
  poId?: string
  poNo?: string
  poItemId?: string
  supplierId?: string
  /** 供应商名称快照 */
  supplierName?: string
  materialId?: string
  materialCode?: string
  materialName?: string
  specModel?: string
  /** 计量单位名（如「台」） */
  unitName?: string
  /** 资产大类：字典 erp_asset_category */
  assetCategory?: string
  /** 合格可转固总量 */
  qualifiedQty?: number
  /** 已转固累计量 */
  capitalizedQty?: number
  /** 来源单价（= 资产原值口径） */
  unitPrice?: number
  /** 验收日期 YYYY-MM-DD */
  receiptDate?: string
  /** 状态：字典 erp_asset_capital_status（PENDING/PARTIAL/CONFIRMED/DISCARDED） */
  capitalStatus?: string
  lastAssetId?: string
  discardReason?: string
  updateByName?: string
  /** 剩余可转固量：列表接口不返回，页面按 qualifiedQty - capitalizedQty 自算；详情接口由服务端给 */
  remainQty?: number
}

/** 池分页查询参数（params.beginTime/endTime 按 receipt_date 过滤） */
export interface AssetCapitalizationQuery extends PageDomain, Partial<AssetCapitalization> {
  /** 收货单号/物料名称/物料编码 关键字 */
  keyword?: string
}

/** 转固确认入参（对应后端 AssetCapitalizationConfirmDTO） */
export interface AssetCapitalizationConfirmForm {
  /** 本次转固台数（正整数，≤ 剩余可转固量） */
  qty?: number
  deptId?: string
  custodianId?: string
  siteId?: string
  /** 启用日期 YYYY-MM-DD */
  enableDate?: string
  /** 取得方式：字典 erp_asset_source_type；留空后端按内购兜底 */
  acquisitionType?: string
  usefulLifeMonths?: number
  residualRate?: number
  /** 折旧方法：字典 erp_asset_depreciation_method */
  depreciationMethod?: string
  /** 质保到期日 YYYY-MM-DD */
  warrantyExpireDate?: string
  /** 资产名称（留空取池行物料名；多台自动追加 -01/-02 后缀） */
  assetName?: string
  specModel?: string
  serialNo?: string
  brand?: string
}

/** 池详情（对应后端 AssetCapitalizationVO） */
export interface AssetCapitalizationDetail {
  pool?: AssetCapitalization
  remainQty?: number
}
