/**
 * GAD 公共远程选择器类型（GAD-FE-04.4.3）。
 *
 * 约定：
 * - id 一律 string，雪花 ID 不允许在前端转 number；
 * - label 是唯一展示文本，调用方不要各自猜 name/code；
 * - disabled 只控制“能否新选”，不代表数据不存在；
 * - includeDisabled 只用于编辑历史数据回显，回显后仍不允许重新选中停用对象。
 */
export type GadId = string

export interface GadSelectOption {
  id: GadId
  label: string
  code?: string
  disabled?: boolean
  status?: string
  parentId?: GadId | null
  children?: GadSelectOption[]
  extra?: Record<string, unknown>
  /** 仅前端回显用：详情只给 ID、无法加载名称时补的占位项 */
  fallback?: boolean
}

export interface GadSelectQuery {
  keyword?: string
  companyId?: GadId
  parentId?: GadId
  pageNum?: number
  pageSize?: number
  includeDisabled?: boolean
}

export interface GadSelectPage {
  rows: GadSelectOption[]
  total: number
}

export interface GadSelectedOptionRequest {
  id: GadId
  companyId?: GadId
  includeDisabled?: boolean
}

export interface GadRemoteSelectProps {
  modelValue?: GadId | GadId[] | null
  companyId?: GadId
  disabled?: boolean
  clearable?: boolean
  multiple?: boolean
  placeholder?: string
}
