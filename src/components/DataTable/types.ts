/**
 * DataTable 列定义
 * 对齐、格式化、状态标签全部由 type 驱动，页面不再逐列写 style
 */

export type ColumnType = 'text' | 'code' | 'number' | 'money' | 'date' | 'status' | 'index'

export type StatusTone = 'info' | 'ok' | 'warn' | 'bad' | 'mute'

export interface StatusOption {
  text: string
  tone: StatusTone
}

export interface ErpColumn<T = Record<string, any>> {
  prop: string
  label: string
  /** 固定宽度；与 minWidth 二选一，弹性列不写 */
  width?: number | string
  minWidth?: number | string
  align?: 'left' | 'center' | 'right'
  type?: ColumnType
  fixed?: 'left' | 'right'
  /** true=本地排序；'custom'=服务端排序（触发 sort-change） */
  sortable?: boolean | 'custom'
  /** 排序箭头顺序，服务端排序常配 ['descending', 'ascending'] */
  sortOrders?: ('ascending' | 'descending')[]
  /** 是否允许在“列设置”中隐藏 */
  hideable?: boolean
  /** 自定义取值，优先级低于 formatter */
  value?: (row: T) => any
  formatter?: (value: any, row: T) => string
  /** type=index 时的起始偏移，前端分页传 (pageNum-1)*pageSize */
  indexBase?: number
  /** type=status 时的枚举映射 */
  statusMap?: Record<string | number, StatusOption>
  /** type=money 的小数位，默认 2 */
  precision?: number
}

/** 状态语义到标签样式的统一映射，业务页面直接复用 */
export const TONE_CLASS: Record<StatusTone, string> = {
  info: 'erp-tag--info',
  ok: 'erp-tag--ok',
  warn: 'erp-tag--warn',
  bad: 'erp-tag--bad',
  mute: 'erp-tag--mute',
}
