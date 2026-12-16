import type { BaseEntity } from '../../../common'

/** 资产分类状态：1启用，0停用 */
export type AssetCategoryStatus = 0 | 1

/** 折旧起算规则（与后端 AssetCategoryConstants.ALLOWED_START_RULES 一致） */
export type DepreciationStartRule = 'NEXT_MONTH' | 'CURRENT_MONTH' | 'MANUAL'

/** 资产分类（表 asset_category，后端 Long 序列化为字符串） */
export interface AssetCategory extends BaseEntity {
  /** 主键（雪花ID） */
  id?: string
  /** 父级分类ID，根节点为空 */
  parentId?: string
  /** 分类编码（全局唯一，独立于资产编号） */
  categoryCode?: string
  /** 国标分类编码（Excel「分类说明」列，企业补充细类为空） */
  nationalCode?: string
  /** 分类名称 */
  categoryName?: string
  /** 分类层级，根节点为 1 */
  categoryLevel?: number
  /** 分类路径，如 /10001/10002/ */
  categoryPath?: string
  /** 是否末级分类：1是 0否 */
  isLeaf?: number
  /** 同级排序号 */
  sortOrder?: number
  /** 状态：1启用 0停用 */
  status?: number
  /** 分类说明 */
  description?: string
  /** 删除标志：0存在 2删除 */
  delFlag?: string
}

/** 分类树节点（树接口出参；末级选择器中非末级节点 disabled=true） */
export interface AssetCategoryNode extends AssetCategory {
  /** 是否禁止在树选择器中选中（仅末级分类可选） */
  disabled?: boolean
  /** 子分类 */
  children?: AssetCategoryNode[]
}

/** 分类树查询条件 */
export interface AssetCategoryQuery {
  /** 关键字（分类编码 OR 分类名称模糊） */
  keyword?: string
  /** 状态：1启用 0停用；为空查全部 */
  status?: number
}

/** 分类新增/修改入参（id 为空=新增；修改时 parentId 不允许变更） */
export interface AssetCategoryForm {
  id?: string
  parentId?: string
  /** 新增必填；修改时传空表示不变 */
  categoryCode?: string
  /** 国标分类编码（可选） */
  nationalCode?: string
  categoryName?: string
  sortOrder?: number
  status?: number
  description?: string
  remark?: string
}

/** 分类移动入参 */
export interface AssetCategoryMoveForm {
  id: string
  /** 目标父级分类ID，空=移动为一级分类 */
  parentId?: string
}

/** 分类启停入参 */
export interface AssetCategoryStatusForm {
  id: string
  status: number
}

/** 分类默认折旧规则（表 asset_category_depreciation） */
export interface AssetCategoryDepreciation extends BaseEntity {
  id?: string
  /** 资产分类ID */
  categoryId?: string
  /** 折旧方法：第一版仅 STRAIGHT_LINE */
  depreciationMethod?: string
  /** 预计使用年限（月） */
  usefulLifeMonths?: number
  /** 预计净残值率（%） */
  residualRate?: number
  /** 年折旧率，小数形式（0.095 表示 9.5%），由后端按年限与残值率重算 */
  annualDepreciationRate?: number
  /** 折旧起算规则 */
  depreciationStartRule?: string
  /** 是否启用默认折旧参数：1是 0否 */
  enabled?: number
  /** 是否已配置完整默认参数（enabled=1 且方法/年限非空） */
  configured?: boolean
  remark?: string
}

/** 分类详情（分类信息 + 引用资产数量 + 默认折旧规则） */
export interface AssetCategoryDetail {
  category: AssetCategory
  /** 引用资产数量（未删除资产） */
  assetCount: number
  depreciation?: AssetCategoryDepreciation
}

/** 分类使用情况中的资产摘要 */
export interface AssetCategoryUsageAsset {
  id?: string
  assetCode?: string
  assetName?: string
  assetStatus?: string
  originalValue?: number
  netValue?: number
}

/** 分类使用情况 */
export interface AssetCategoryUsage {
  categoryId?: string
  categoryCode?: string
  categoryName?: string
  /** 引用资产数量 */
  assetCount: number
  /** 资产摘要（最多 20 条） */
  assets: AssetCategoryUsageAsset[]
}

/** 分类模板初始化结果（幂等） */
export interface AssetCategorySeedResult {
  created: number
  skipped: number
  total: number
  /** 同时写入的默认折旧规则条数 */
  depreciationCreated?: number
  /** 「不计提」未写折旧规则的条数（土地分支） */
  notDepreciated?: number
}

/** 税法口径分类行（折旧口径卡片，只读展示） */
export interface DepreciationPolicyCategory {
  /** 资产类别 */
  assetType: string
  /** 最低折旧/摊销年限 */
  minYears: string
  /** 年折旧率（残值5%），空字符串表示不适用 */
  annualRate: string
  /** 政策依据 */
  policyBasis: string
}

/** 关键规则条目 */
export interface DepreciationPolicyRule {
  title: string
  description: string
  policyBasis: string
}

/** 固定资产折旧口径（税法口径参考表） */
export interface AssetDepreciationPolicy {
  categories: DepreciationPolicyCategory[]
  rules: DepreciationPolicyRule[]
  /** 口径来源说明 */
  source?: string
}
