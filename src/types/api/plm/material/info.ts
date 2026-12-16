import type { BaseEntity, PageDomain } from '../../common'

/** 物料主档（表 material） */
export interface Material extends BaseEntity {
  /** 主键（后端 Long 序列化为字符串，避免精度丢失） */
  id?: string
  /** 物料编码：编码中心发号，新增时留空由后端生成 */
  materialCode?: string
  /** 物料名称 */
  materialName?: string
  /** 规格型号 */
  specModel?: string
  /** 物料分类ID（字典 erp_material_category 的 dict_code，0 表示未分类） */
  categoryId?: number | string
  /** 物料属性：字典 erp_material_type（1原材料 2半成品 3产成品 4辅料） */
  materialType?: string
  /** 基本计量单位ID（字典 erp_material_unit 的 dict_code，雪花ID以字符串下发） */
  baseUnitId?: number | string
  /** 基本计量单位名称（后端列表/详情填充，非库列） */
  baseUnitName?: string
  /** 是否启用批次管理："0" 否 / "1" 是 */
  isBatch?: string
  /** 是否启用序列号管理："0" 否 / "1" 是 */
  isSerial?: string
  /** 物料状态：字典 erp_material_status（0正常 1停用 2淘汰） */
  status?: string
  /** 删除标志：0 存在 / 2 删除 */
  delFlag?: string
}

/** 物料列表查询参数（字段名与 Material 实体一致，后端按实体属性过滤） */
export interface MaterialQueryParams extends PageDomain {
  /** 物料编码（模糊） */
  materialCode?: string
  /** 物料名称（模糊） */
  materialName?: string
  /** 规格型号（模糊） */
  specModel?: string
  /** 物料属性：1 原材料 / 2 半成品 / 3 产成品 / 4 辅料 */
  materialType?: string
  /** 物料状态：0 正常 / 1 停用 / 2 淘汰 */
  status?: string
  /** 物料分类ID */
  categoryId?: number | string
  /** 基本计量单位ID */
  baseUnitId?: number | string
}

/** 物料分类下拉选项（/material/info/categoryOptions 出参） */
export interface MaterialCategoryOption {
  /** 分类ID（字典 erp_material_category 的 dict_code，雪花ID以字符串下发） */
  value?: string
  /** 分类名称 */
  label?: string
}

/** 物料单位下拉选项（字典 erp_material_unit，value = dict_code，与 material.base_unit_id 同口径） */
export interface MaterialUnitOption {
  /** 单位ID（字典 erp_material_unit 的 dict_code，雪花ID以字符串下发） */
  value: string
  /** 单位名称 */
  label: string
}

/** 物料选择器项（/material/info/options 出参，仅正常状态、最多 200 条） */
export interface MaterialOption {
  /** 物料ID（Long 序列化为字符串） */
  id?: string
  /** 物料编码 */
  materialCode?: string
  /** 物料名称 */
  materialName?: string
  /** 规格型号 */
  specModel?: string
  /** 基本计量单位ID */
  baseUnitId?: string
}
