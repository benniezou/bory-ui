import type { BaseEntity, PageDomain } from '../common'

/** 点检模板明细项（表 asset_inspection_template_item） */
export interface AssetInspectionTemplateItem {
  id?: string
  templateId?: string
  /** 检查项名称 */
  itemName?: string
  /** 点检方法说明 */
  checkMethod?: string
  /** 值类型：字典 erp_asset_value_type（BOOLEAN/NUMERIC） */
  valueType?: string
  /** 上限（NUMERIC） */
  upperLimit?: number
  /** 下限（NUMERIC） */
  lowerLimit?: number
  /** 计量单位 */
  unit?: string
  /** 排序 */
  sortOrder?: number
}

/** 点检模板（表 asset_inspection_template） */
export interface AssetInspectionTemplate extends BaseEntity {
  id?: string
  /** 模板编码（公司内唯一） */
  templateCode?: string
  /** 模板名称 */
  templateName?: string
  /** 适用资产大类：字典 erp_asset_category */
  assetCategory?: string
  /** 点检周期：字典 erp_asset_inspection_cycle */
  cycleType?: string
  /** 状态（0 正常 / 1 停用） */
  status?: string
  updateByName?: string
  /** 检查项明细（详情/保存时携带） */
  items?: AssetInspectionTemplateItem[]
}

/** 点检模板保存入参 */
export type AssetInspectionTemplateForm = AssetInspectionTemplate

/** 点检记录（表 asset_inspection_record） */
export interface AssetInspectionRecord extends BaseEntity {
  id?: string
  /** 点检单号 */
  recordNo?: string
  assetId?: string
  assetCode?: string
  assetName?: string
  templateId?: string
  inspectorId?: string
  /** 点检人姓名快照 */
  inspectorName?: string
  /** 点检时间 */
  inspectTime?: string
  /** 总判定：字典 erp_asset_inspection_result */
  overallResult?: string
  /** 异常自动触发的维修工单ID（无异常为空） */
  triggeredRepairId?: string
  updateByName?: string
}

/** 点检记录明细（表 asset_inspection_record_detail） */
export interface AssetInspectionRecordDetail {
  id?: string
  recordId?: string
  templateItemId?: string
  /** 检查项名称快照 */
  itemName?: string
  /** 实测值 */
  measuredVal?: number
  /** 单项结论：NORMAL/ABNORMAL */
  checkResult?: string
  /** 异常描述 */
  abnormalDesc?: string
}

/** 点检记录详情（主记录 + 逐项结论） */
export interface AssetInspectionDetail {
  record?: AssetInspectionRecord
  details?: AssetInspectionRecordDetail[]
}

/** 执行点检单项入参 */
export interface AssetInspectionItemResult {
  templateItemId?: string
  /** 实测值（NUMERIC 必填） */
  measuredVal?: number
  /** 单项结论（BOOLEAN 必填；NUMERIC 可空，越界由服务端强制 ABNORMAL） */
  checkResult?: string
  /** 异常描述（异常项必填） */
  abnormalDesc?: string
}

/** 执行点检入参 */
export interface AssetInspectionExecuteForm {
  assetId?: string
  templateId?: string
  /** 点检时间（空取当前时间） */
  inspectTime?: string
  items?: AssetInspectionItemResult[]
}

/** 点检模板查询参数 */
export interface AssetInspectionTemplateQuery extends PageDomain, Partial<AssetInspectionTemplate> {}

/** 点检记录查询参数 */
export interface AssetInspectionRecordQuery extends PageDomain, Partial<AssetInspectionRecord> {}
