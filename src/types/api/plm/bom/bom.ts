import type { BaseEntity, PageDomain } from '../../common'

/** BOM 主表（表 material_bom） */
export interface MaterialBom extends BaseEntity {
  /** 主键（后端 Long 序列化为字符串，避免精度丢失） */
  id?: string
  /** BOM 单号：编码中心发号，新增时留空由后端生成 */
  bomNo?: string
  /** 成品物料ID，关联 material.id */
  parentMaterialId?: string
  /** BOM类型：字典 erp_bom_type（1制造BOM 2工程BOM 3成本BOM） */
  bomType?: string
  /** 版本号，如 V1.0、V1.1 */
  bomVersion?: string
  /** 基准产出数量（通常为 1） */
  baseQty?: number
  /** 是否当前默认生效版本："0" 否 / "1" 是 */
  isDefault?: string
  /** BOM状态：字典 erp_bom_status（0草稿 1审核中 2已发布 3已归档） */
  bomStatus?: string
  /** 发布生效时间 */
  effectiveTime?: string
  /** 删除标志：0 存在 / 2 删除 */
  delFlag?: string
  /** 成品料号，列表/详情查询时后端填充（非数据库字段） */
  parentMaterialCode?: string
  /** 成品名称，列表/详情查询时后端填充（非数据库字段） */
  parentMaterialName?: string
  /** 成品规格型号，列表/详情查询时后端填充（非数据库字段） */
  parentSpecModel?: string
  /** 详情接口附带：子件明细（含替代料） */
  items?: MaterialBomItem[]
}

/** BOM 子件明细（表 material_bom_item，无逻辑删除，随草稿整表替换） */
export interface MaterialBomItem extends BaseEntity {
  id?: string
  /** 所属BOM主表ID */
  bomId?: string
  /** 行号，建议 10 递增；留空由服务端自动编排 */
  lineNo?: number
  /** 子件物料ID */
  childMaterialId?: string
  /** 发料计量单位ID */
  unitId?: string | number
  /** 用量分子 */
  numeratorQty?: number
  /** 用量分母 */
  denominatorQty?: number
  /** 工艺损耗率（%），如 2.5 代表 2.5% */
  scrapRate?: number
  /** 装配工序号，如 OP10 */
  operationSeq?: string
  /** 装配位号，如 R1,R2 */
  positionNo?: string
  /** 供应方式：字典 erp_bom_supply_type（1正常领料 2倒冲扣料 3虚拟件展开 4客供料） */
  supplyType?: string
  /** 子件物料编码，详情查询时后端填充（非数据库字段） */
  childMaterialCode?: string
  /** 子件物料名称，详情查询时后端填充（非数据库字段） */
  childMaterialName?: string
  /** 子件规格型号，详情查询时后端填充（非数据库字段） */
  childSpecModel?: string
  /** 发料单位名称，详情查询时后端填充（非数据库字段） */
  childUnitName?: string
  /** 替代料列表 */
  substitutes?: MaterialBomSubstitute[]
}

/** BOM 替代料（表 material_bom_substitute，随草稿整表替换） */
export interface MaterialBomSubstitute extends BaseEntity {
  id?: string
  /** 关联BOM子件行ID */
  bomItemId?: string
  /** 替代物料ID */
  subMaterialId?: string
  /** 替代组编码（同组内按优先级替换），留空默认 A */
  replaceGroup?: string
  /** 替代优先级（数字越小优先级越高），留空按提交顺序递增 */
  priority?: number
  /** 替代用量系数（1 单位原物料 = N 单位替代料），留空默认 1 */
  replaceRatio?: number
  /** 生效日期（yyyy-MM-dd），留空默认当天 */
  effectiveDate?: string
  /** 失效日期（yyyy-MM-dd），为空表示长期有效 */
  expireDate?: string
  /** 替代物料编码，详情查询时后端填充（非数据库字段） */
  subMaterialCode?: string
  /** 替代物料名称，详情查询时后端填充（非数据库字段） */
  subMaterialName?: string
  /** 替代物料规格型号，详情查询时后端填充（非数据库字段） */
  subSpecModel?: string
}

/** BOM 列表查询参数（字段名与 MaterialBom 实体一致） */
export interface MaterialBomQueryParams extends PageDomain {
  /** BOM单号（模糊） */
  bomNo?: string
  /** 成品物料ID */
  parentMaterialId?: string
  /** BOM类型：1 制造BOM / 2 工程BOM / 3 成本BOM */
  bomType?: string
  /** BOM状态：0 草稿 / 1 审核中 / 2 已发布 / 3 已归档 */
  bomStatus?: string
}

/** BOM 展开/毛需求查询参数 */
export interface BomExpandQuery {
  /** 成品物料ID */
  materialId: string
  /** BOM类型，默认 1 制造BOM */
  bomType?: string
  /** 目标生产数量，默认 1 */
  targetQty?: number
}

/** 多级 BOM 树节点（/material/bom/engine/tree 出参） */
export interface BomTreeNode {
  /** 层级，根节点为 0 */
  level?: number
  /** 所在 BOM 主表ID */
  bomId?: string
  /** 子件行ID（根节点为空） */
  bomItemId?: string
  /** 行号 */
  lineNo?: number
  /** 物料ID */
  materialId?: string
  /** 物料编码，后端填充（非数据库字段） */
  materialCode?: string
  /** 物料名称，后端填充（非数据库字段） */
  materialName?: string
  /** 规格型号，后端填充（非数据库字段） */
  specModel?: string
  /** 发料计量单位ID */
  unitId?: string
  /** 发料计量单位名称，后端填充（非数据库字段） */
  unitName?: string
  /** 供应方式 */
  supplyType?: string
  /** 工序号 */
  operationSeq?: string
  /** 位号 */
  positionNo?: string
  /** 单层用量（含损耗） */
  unitUsagePerParent?: number
  /** 累计毛需求量 */
  totalGrossQty?: number
  /** 是否还有下级 BOM */
  hasSubBom?: boolean
  /** 子节点 */
  children?: BomTreeNode[]
}

/** 毛需求汇总行（/material/bom/engine/requirements 出参） */
export interface GrossRequirementRow {
  /** 物料ID */
  materialId?: string
  /** 物料编码，后端填充（非数据库字段） */
  materialCode?: string
  /** 物料名称，后端填充（非数据库字段） */
  materialName?: string
  /** 规格型号，后端填充（非数据库字段） */
  specModel?: string
  /** 发料计量单位ID */
  unitId?: string
  /** 发料计量单位名称，后端填充（非数据库字段） */
  unitName?: string
  /** 供应方式 */
  supplyType?: string
  /** 汇总毛需求总量 */
  grossQty?: number
}

/** 物料反查（where-used）查询参数 */
export interface BomWhereUsedQuery {
  /** 被引用的物料ID */
  materialId: string
  /** BOM类型：1制造BOM 2工程BOM 3成本BOM；为空查全部类型 */
  bomType?: string
}

/**
 * 物料反查行（/material/bom/engine/where-used 出参）
 * 一行代表某条 BOM 明细引用了目标物料，随行带出 BOM 版本与成品物料信息
 */
export interface BomWhereUsedRow {
  /** BOM 主表ID */
  bomId?: string
  /** BOM 单号 */
  bomNo?: string
  /** BOM类型：字典 erp_bom_type */
  bomType?: string
  /** 版本号 */
  bomVersion?: string
  /** BOM状态：字典 erp_bom_status */
  bomStatus?: string
  /** 是否默认生效版本：0否 1是 */
  isDefault?: string
  /** 发布生效时间 */
  effectiveTime?: string
  /** 成品物料ID */
  parentMaterialId?: string
  /** 成品料号 */
  parentMaterialCode?: string
  /** 成品名称 */
  parentMaterialName?: string
  /** 成品规格型号 */
  parentSpecModel?: string
  /** 子件行ID */
  bomItemId?: string
  /** 行号 */
  lineNo?: number
  /** 用量分子 */
  numeratorQty?: number
  /** 用量分母 */
  denominatorQty?: number
  /** 工艺损耗率（%） */
  scrapRate?: number
  /** 发料计量单位ID */
  unitId?: string
  /** 发料计量单位名称 */
  unitName?: string
}

/** 子件明细保存 / 循环预检入参 */
export interface BomCycleCheckPayload {
  /** BOM 主表ID */
  bomId: string
  /** 子件明细（整份草稿，提交空列表表示清空） */
  itemList: MaterialBomItem[]
}

/** 复制升版入参 */
export interface BomUpgradePayload {
  /** 源BOM主表ID */
  sourceBomId: string
  /** 新BOM单号，留空由编码中心发号 */
  newBomNo?: string
  /** 新版本号，留空按源版本号自增 */
  newVersion?: string
  /** 变更原因 */
  changeReason: string
}

/** BOM 工程变更记录（表 material_bom_ecn_log） */
export interface BomEcnLog extends BaseEntity {
  id?: string
  /** 工程变更单号（ECN） */
  ecnNo?: string
  /** 成品物料ID */
  parentMaterialId?: string
  /** 变更前原BOM主表ID */
  sourceBomId?: string
  /** 变更后新BOM主表ID */
  targetBomId?: string
  /** 变更原因摘要 */
  changeReason?: string
  /** 变更明细对比（JSON 文本：新增/删除/修改行 + 汇总） */
  changeDetail?: string
  /** 审批状态：字典 erp_bom_ecn_status（0待审 1通过 2驳回） */
  approveStatus?: string
}
