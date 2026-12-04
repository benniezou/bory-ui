import type { BaseEntity, PageDomain } from '../common'

/** 检验项目（表 quality_item） */
export interface QcItem extends BaseEntity {
  id?: string
  /** 所属检验标准ID */
  baselineId?: string
  /** 检验项目编码（同一标准内唯一） */
  itemCode?: string
  /** 检验项目名称 */
  itemName?: string
  /** 项目分类：字典 qc_item_category */
  itemCategory?: string
  /** 缺陷等级：字典 qc_defect_level（CR/MAJOR/MINOR） */
  defectLevel?: string
  /** 值类型：字典 qc_value_type（NUMERIC/BOOLEAN/TEXT） */
  valueType?: string
  /** 标准值（定量有效） */
  standardVal?: number
  /** 上限值 USL */
  upperLimit?: number
  /** 下限值 LSL */
  lowerLimit?: number
  /** 计量单位 */
  unit?: string
  /** 检具 */
  inspectionTool?: string
  /** 检验方法 */
  inspectionMethod?: string
  /** 是否必检：1 必检 / 0 非必检 */
  isMandatory?: string
  /** 排序号 */
  sortOrder?: number
  delFlag?: string
}

/** 检验标准基线（表 quality_baseline） */
export interface QcBaseline extends BaseEntity {
  id?: string
  /** 检验标准编码（与版本组合唯一） */
  baselineCode?: string
  /** 检验标准名称 */
  baselineName?: string
  /** 检验类型：字典 qc_insp_type */
  inspType?: string
  /** 适用物料ID（空=不限） */
  materialId?: string
  /** 适用物料编码快照（服务端按物料主档回填） */
  materialCode?: string
  /** 适用物料分类ID（空=不限） */
  categoryId?: string
  /** 特定供应商ID（空=不限） */
  supplierId?: string
  /** 版本号 */
  version?: string
  /** 抽样方案：字典 qc_sampling_plan */
  samplingPlan?: string
  /** 主要缺陷 AQL */
  aqlMajor?: number
  /** 次要缺陷 AQL */
  aqlMinor?: number
  /** 状态：0 正常 / 1 停用 / 2 草稿 */
  status?: string
  /** 生效日期 */
  effectiveDate?: string
  /** 失效日期 */
  expiryDate?: string
  delFlag?: string
  /** 检验项目明细（详情/保存时携带） */
  items?: QcItem[]
}

/** 检验标准查询参数 */
export interface QcBaselineQueryParams extends PageDomain {
  baselineCode?: string
  baselineName?: string
  inspType?: string
  materialId?: string
  categoryId?: string
  supplierId?: string
  status?: string
}

/** 检验标准保存入参（新增/修改同构，items 整单替换） */
export type QcBaselineSaveDTO = QcBaseline
