/**
 * 物料 / BOM 模块 - 共享常量与工具函数
 *
 * 使用方式：
 *   import { loadMaterialOptions, materialLabelById } from './shared'
 */
import { listMaterialCategoryOptions, listMaterialOptions } from '@/api/plm/material/info'
import { getDicts } from '@/api/system/dict/data'
import type { MaterialCategoryOption, MaterialOption, MaterialUnitOption } from '@/types/api/plm/material/info'

/** 字典项（useDict 出参元素） */
export interface DictOption {
  label: string
  value: string
  /** 标签颜色：对应 sys_dict_data.list_class */
  elTagType?: string
  elTagClass?: string
}

// ==================== 是否选项 ====================

/**
 * 物料批次/序列号管理选项
 * 注意：后端物料标志取值为 "0/1"，与 sys_yes_no 的 Y/N 枚举不同，这里用本地常量
 */
export const yesNoOptions = [
  { value: '0', label: '否' },
  { value: '1', label: '是' },
]

/** 是否标志回显：0 否 / 1 是 */
export function yesNoLabel(value?: string): string {
  if (value === null || value === undefined || value === '') return '-'
  return value === '1' ? '是' : '否'
}

// ==================== 字典工具 ====================

/** 按字典值取标签；字典未加载时回退原值。雪花 ID 以字符串下发，比较前统一转 String */
export function dictLabel(options: DictOption[], value?: string | number): string {
  if (value === null || value === undefined || value === '') return ''
  return options.find((item) => String(item.value) === String(value))?.label || String(value)
}

/** 按字典项 list_class 取 el-tag 颜色；取不到时回退 info */
export function dictTagType(options: DictOption[], value?: string | number, fallback = 'info'): string {
  return options.find((item) => String(item.value) === String(value))?.elTagType || fallback
}

// ==================== 物料分类选项 ====================

/** 分类选项：模块级缓存，列表/表单/详情共用一次请求 */
let categoryOptionCache: MaterialCategoryOption[] | null = null
let categoryOptionPromise: Promise<MaterialCategoryOption[]> | null = null

/** 加载物料分类选项（材料类别字典 erp_material_category，value = dict_code） */
export function loadMaterialCategoryOptions(force = false): Promise<MaterialCategoryOption[]> {
  if (!force && categoryOptionCache) return Promise.resolve(categoryOptionCache)
  if (!categoryOptionPromise) {
    categoryOptionPromise = listMaterialCategoryOptions()
      .then((res) => {
        categoryOptionCache = res.data || []
        return categoryOptionCache
      })
      .finally(() => {
        categoryOptionPromise = null
      })
  }
  return categoryOptionPromise
}

/**
 * 分类回显：0/空表示未分类；字典里找不到（如禁用分类）时回退 "ID:xxx"，避免空白
 */
export function categoryLabelById(id?: string | number | null, options: MaterialCategoryOption[] = []): string {
  if (id === null || id === undefined || id === '') return '-'
  if (String(id) === '0') return '未分类'
  const found = options.find((item) => String(item.value) === String(id))
  return found?.label || `ID:${id}`
}

// ==================== 物料单位选项 ====================

/** 单位选项：模块级缓存，物料档案/BOM 表单共用一次请求 */
let unitOptionCache: MaterialUnitOption[] | null = null
let unitOptionPromise: Promise<MaterialUnitOption[]> | null = null

/**
 * 加载基本单位选项（字典 erp_material_unit，value = dict_code）
 * 不能用 useDict：其出参 value 是 dictValue，而 base_unit_id 落库的是 dict_code，回填会匹配不上
 */
export function loadMaterialUnitOptions(force = false): Promise<MaterialUnitOption[]> {
  if (!force && unitOptionCache) return Promise.resolve(unitOptionCache)
  if (!unitOptionPromise) {
    unitOptionPromise = getDicts('erp_material_unit')
      .then((res) => {
        unitOptionCache = (res.data || []).map((item) => ({
          value: String(item.dictCode),
          label: item.dictLabel || ''
        }))
        return unitOptionCache
      })
      .finally(() => {
        unitOptionPromise = null
      })
  }
  return unitOptionPromise
}

// ==================== 物料选择器 ====================

/** 物料选项：模块级缓存，列表/表单/明细抽屉共用一次请求 */
let materialOptionCache: MaterialOption[] | null = null
let materialOptionPromise: Promise<MaterialOption[]> | null = null

/** 加载物料选项（仅正常状态，后端上限 200 条） */
export function loadMaterialOptions(force = false): Promise<MaterialOption[]> {
  if (!force && materialOptionCache) return Promise.resolve(materialOptionCache)
  if (!materialOptionPromise) {
    materialOptionPromise = listMaterialOptions()
      .then((res) => {
        materialOptionCache = res.data || []
        return materialOptionCache
      })
      .finally(() => {
        materialOptionPromise = null
      })
  }
  return materialOptionPromise
}

/** 物料展示名：编码 + 名称 */
export function materialOptionLabel(option?: MaterialOption): string {
  if (!option) return ''
  const label = [option.materialCode, option.materialName].filter(Boolean).join(' ')
  return label || (option.id ? String(option.id) : '')
}

/**
 * 按物料ID取展示名
 * 选项里找不到（停用/淘汰物料不在选择器内）时回退 "ID:xxx"，避免空白
 */
export function materialLabelById(id?: string | number, options: MaterialOption[] = []): string {
  if (id === null || id === undefined || id === '') return '-'
  const found = options.find((item) => String(item.id) === String(id))
  return found ? materialOptionLabel(found) : `ID:${id}`
}

// ==================== 数值工具 ====================

/** 数量格式化：去除无意义的尾零，保留最多 6 位小数；空值返回 "-" */
export function formatQty(value?: number | string | null): string {
  if (value === null || value === undefined || value === '') return '-'
  const num = Number(value)
  if (Number.isNaN(num)) return String(value)
  return String(Number(num.toFixed(6)))
}
