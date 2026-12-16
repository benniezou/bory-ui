/**
 * GAD 公共远程选择器类型（GAD-FE-04.4.3）。
 *
 * 约定：
 * - id 一律 string，雪花 ID 不允许在前端转 number；
 * - label 是唯一展示文本，调用方不要各自猜 name/code；
 * - disabled 只控制“能否新选”，不代表数据不存在；
 * - includeDisabled 只用于编辑历史数据回显，回显后仍不允许重新选中停用对象。
 */
export type Id = string

export interface SelectOption {
  id: Id
  label: string
  code?: string
  disabled?: boolean
  status?: string
  parentId?: Id | null
  children?: SelectOption[]
  extra?: Record<string, unknown>
  /** 仅前端回显用：详情只给 ID、无法加载名称时补的占位项 */
  fallback?: boolean
}

export interface SelectQuery {
  keyword?: string
  companyId?: Id
  parentId?: Id
  pageNum?: number
  pageSize?: number
  includeDisabled?: boolean
}

export interface SelectPage {
  rows: SelectOption[]
  total: number
}

export interface SelectedOptionRequest {
  id: Id
  companyId?: Id
  includeDisabled?: boolean
}

export interface RemoteSelectProps {
  modelValue?: Id | Id[] | null
  companyId?: Id
  disabled?: boolean
  clearable?: boolean
  multiple?: boolean
  placeholder?: string
}
