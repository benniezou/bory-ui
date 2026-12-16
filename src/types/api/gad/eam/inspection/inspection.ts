import type { BaseEntity } from '../../../common'

/** 点检模板查询 */
export interface InspectionTemplateQuery {
  pageNum?: number
  pageSize?: number
  templateCode?: string
  templateName?: string
  businessType?: string
  status?: string
}

/** 检查项库查询 */
export interface InspectionItemQuery {
  pageNum?: number
  pageSize?: number
  itemCode?: string
  itemName?: string
  itemCategory?: string
  status?: string
}

/** 点检记录查询 */
export interface InspectionRecordQuery {
  pageNum?: number
  pageSize?: number
  inspectionNo?: string
  equipCode?: string
  equipName?: string
  inspectionStatus?: string
  inspectionResult?: string
  businessType?: string
}

/** 检查项库（表 md_equipment_inspection_item） */
export interface InspectionItem extends BaseEntity {
  id?: string
  itemCode?: string
  itemName?: string
  /** 项目分类：字典 erp_asset_inspection_category */
  itemCategory?: string
  checkMethod?: string
  standardValue?: string
  minValue?: number
  maxValue?: number
  unit?: string
  requiredFlag?: number
  status?: number
  version?: number
}

/** 点检模板（表 md_equipment_inspection_template） */
export interface InspectionTemplate extends BaseEntity {
  id?: string
  templateCode?: string
  templateName?: string
  /** 业务类型：INSPECTION 等 */
  businessType?: string
  /** 点检类型：字典 erp_asset_inspection_cycle */
  inspectionType?: string
  templateVersion?: number
  description?: string
  status?: string
  version?: number
  updateByName?: string
}

/** 模板明细（表 asset_inspection_template_item，引用检查项库） */
export interface InspectionTemplateItem {
  id?: string
  templateId?: string
  itemId?: string
  sortOrder?: number
  requiredFlag?: number
  standardValue?: string
  minValue?: number
  maxValue?: number
  /** 项目编码（详情回填，只读） */
  itemCode?: string
  /** 项目名称（详情回填，只读） */
  itemName?: string
  /** 检查方式（详情回填，只读） */
  checkMethod?: string
  /** 单位（详情回填，只读） */
  unit?: string
  /** 项目库标准值（模板级覆盖为空时的回落值） */
  itemStandardValue?: string
  /** 项目库下限（模板级覆盖为空时的回落值） */
  itemMinValue?: number
  /** 项目库上限（模板级覆盖为空时的回落值） */
  itemMaxValue?: number
}

/** 模板表单（明细整单提交） */
export interface InspectionTemplateForm {
  template: InspectionTemplate
  items: InspectionTemplateItem[]
}

/** 点检记录（表 md_equipment_inspection） */
export interface InspectionRecord extends BaseEntity {
  id?: string
  inspectionNo?: string
  businessType?: string
  businessId?: string
  assetId?: string
  templateId?: string
  templateVersion?: number
  inspectionDate?: string
  inspectorId?: string
  /** 点检状态：DRAFT/SUBMITTED 等 */
  inspectionStatus?: string
  abnormalCount?: number
  inspectionResult?: string
  submittedAt?: string
  version?: number
  updateByName?: string
  /** 设备编码（关联设备后回填） */
  equipCode?: string
  /** 设备名称 */
  equipName?: string
}

/** 记录明细（表 asset_inspection_record_detail） */
export interface InspectionRecordDetail {
  id?: string
  recordId?: string
  itemId?: string
  itemCode?: string
  itemName?: string
  checkMethod?: string
  standardValue?: string
  actualValue?: string
  /** 单项结论：PASS-正常 / ABNORMAL-异常 / NA-不适用（对齐 DDL） */
  result?: string
  abnormalDescription?: string
  attachmentIds?: string
}

/** 记录表单（主记录 + 逐项结论整单提交） */
export interface InspectionRecordForm {
  equipId?: string
  record: InspectionRecord
  details: InspectionRecordDetail[]
}

/** 记录详情（record + details） */
export interface InspectionRecordBundle {
  record: InspectionRecord
  details: InspectionRecordDetail[]
}
