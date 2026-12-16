/**
 * 客户模块 - 共享常量与工具函数
 *
 * 使用方式：
 *   import { currencyOptions, dictLabel, formatMoney } from './shared'
 */
import { listOwnerOptions } from '@/api/erp/customer/info'
import type { CustomerTag, OwnerOption } from '@/types/api/erp/customer/info'

/** 字典项（useDict 出参元素） */
export interface DictOption {
  label: string
  value: string
  /** 标签颜色：对应 sys_dict_data.list_class */
  elTagType?: string
  elTagClass?: string
}

// ==================== 币种 ====================

export const currencyOptions = ['CNY', 'USD', 'EUR', 'HKD', 'JPY', 'GBP'].map((value) => ({ value, label: value }))

/** 启用状态（联系人 / 地址 / 银行账户共用，0启用 1停用）：静态选项，无需字典 */
export const enableStatusOptions: DictOption[] = [
  { value: '0', label: '启用', elTagType: 'success' },
  { value: '1', label: '停用', elTagType: 'info' },
]

// ==================== 字典工具 ====================

/** 按字典值取标签；字典未加载时回退原值 */
export function dictLabel(options: DictOption[], value?: string): string {
  if (value === null || value === undefined || value === '') return ''
  return options.find((item) => item.value === value)?.label || value
}

/** 按字典项 list_class 取 el-tag 颜色；取不到时回退 info */
export function dictTagType(options: DictOption[], value?: string, fallback = 'info'): string {
  return options.find((item) => item.value === value)?.elTagType || fallback
}

// ==================== 归属销售员 ====================

/** 归属销售员选项：模块级缓存，表单/抽屉/分配对话框共用一次请求 */
let ownerOptionCache: OwnerOption[] | null = null
let ownerOptionPromise: Promise<OwnerOption[]> | null = null

/** 加载归属销售员选项（仅启用状态，后端上限 500 条） */
export function loadOwnerOptions(force = false): Promise<OwnerOption[]> {
  if (!force && ownerOptionCache) return Promise.resolve(ownerOptionCache)
  if (!ownerOptionPromise) {
    ownerOptionPromise = listOwnerOptions()
      .then((res) => {
        ownerOptionCache = res.data || []
        return ownerOptionCache
      })
      .finally(() => {
        ownerOptionPromise = null
      })
  }
  return ownerOptionPromise
}

/** 销售员展示名：中文姓名优先，其次登录账号 */
export function ownerOptionLabel(option?: OwnerOption): string {
  if (!option) return ''
  return option.cnName || option.userName || (option.userId ? String(option.userId) : '')
}

// ==================== 工具函数 ====================

/**
 * 格式化金额：千分位 + 两位小数 + 币种后缀
 * 空值返回 "-"
 */
export function formatMoney(value?: number | string | null, currency?: string): string {
  if (value === null || value === undefined || value === '') return '-'
  const amount = Number(value)
  if (Number.isNaN(amount)) return String(value)
  const text = amount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return currency ? `${text} ${currency}` : text
}

/** 拼接省市区与详细地址 */
export function formatAddress(province?: string, city?: string, district?: string, detail?: string): string {
  const region = [province, city, district].filter(Boolean).join('')
  return [region, detail].filter(Boolean).join(' ') || '-'
}

/**
 * 格式化日期时间：兼容后端 Date 的 "yyyy-MM-dd HH:mm:ss" 与 ISO 串
 * 空值返回 "-"
 */
export function formatDateTime(value?: string | null): string {
  if (!value) return '-'
  const text = String(value).replace('T', ' ')
  return text.length > 19 ? text.slice(0, 19) : text
}

// ==================== 标签与日志展示 ====================

/** 标签样式：用字典色生成浅底深字，未配置颜色时回退主色 */
export function tagStyle(tag: CustomerTag): Record<string, string> {
  const color = tag.colorHex || '#1e3a5f'
  return { color, borderColor: color, backgroundColor: color + '14' }
}

/** 变更日志模块中文名 */
export const logModuleLabels: Record<string, string> = {
  MASTER: '主档',
  CONTACT: '联系人',
  ADDRESS: '地址',
  BANK: '银行账户',
  OWNER: '负责人',
  TAG: '标签',
}

/** 变更日志操作类型中文名 */
export const logOperationLabels: Record<string, string> = {
  CREATE: '新增',
  UPDATE: '修改',
  DELETE: '删除',
  ASSIGN: '移交',
  DEFAULT: '设默认',
  STATUS: '状态变更',
  BIND: '绑定',
}

/** 操作类型标签颜色（el-tag type） */
export function logOperationTagType(operation?: string): string {
  switch (operation) {
    case 'CREATE':
      return 'success'
    case 'DELETE':
      return 'danger'
    case 'UPDATE':
      return 'warning'
    default:
      return 'info'
  }
}
