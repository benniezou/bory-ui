/**
 * 供应商模块 - 共享常量与工具函数
 *
 * 使用方式：
 *   import { formatMoney, supplierLevelOptions } from './shared'
 */

// ==================== 供应商类型 ====================

// 供应商类型选项来自字典 supplier_type（系统管理 → 字典管理 → 供应商类型），
// 组件内用 useDict('supplier_type') 获取，列表用 selectDictLabel 回显。

// ==================== 供应商等级 ====================

/** 供应商等级常用选项（等级按系统字典维护，表单允许自定义录入） */
export const supplierLevelOptions = ['A', 'B', 'C', 'D'].map((value) => ({ value, label: value }))

// ==================== 状态（供应商/联系人/银行账户共用 0 启用 1 停用） ====================

export const enableStatusOptions = [
  { value: '0', label: '启用' },
  { value: '1', label: '停用' },
]

/** 状态文本映射 */
export const enableStatusLabel = (value?: string): string => (value === '1' ? '停用' : '启用')

/** 状态 Tag 颜色映射 */
export const enableStatusTagType = (value?: string): string => (value === '1' ? 'danger' : 'success')

// ==================== 纳税人类型 ====================

export const taxpayerTypeOptions = [
  { value: 'GENERAL', label: '一般纳税人' },
  { value: 'SMALL_SCALE', label: '小规模纳税人' },
  { value: 'OTHER', label: '其他' },
]

// ==================== 贸易条款 ====================

/** 贸易条款常用选项（允许在表单中自定义录入） */
export const tradeTermsOptions = ['EXW', 'FOB', 'CIF', 'DDP'].map((value) => ({ value, label: value }))

// ==================== 币种 ====================

export const currencyOptions = ['CNY', 'USD', 'EUR', 'HKD', 'JPY', 'GBP'].map((value) => ({ value, label: value }))

// ==================== 国家/地区 ====================

// 国家/地区选项来自字典 supplier_region（系统管理 → 字典管理 → 供应商地区），
// 组件内用 useDict('supplier_region') 获取，不再维护前端常量。

// ==================== 联系人角色 ====================

export const contactRoleOptions = [
  { value: 'PURCHASE', label: '采购' },
  { value: 'QUALITY', label: '质量' },
  { value: 'FINANCE', label: '财务' },
  { value: 'SALES', label: '销售' },
  { value: 'GENERAL', label: '综合' },
  { value: 'OTHER', label: '其他' },
]

/** 联系人角色文本映射 */
export const contactRoleLabel = (value?: string): string =>
  contactRoleOptions.find((item) => item.value === value)?.label || value || '-'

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

/** 银行账号掩码展示（只展示末四位） */
export function maskBankAccount(last4?: string): string {
  return last4 ? `**** **** ${last4}` : '-'
}

/** 官方网站跳转地址（缺少协议时补 https://） */
export function websiteHref(url?: string): string {
  if (!url) return ''
  return /^https?:\/\//i.test(url) ? url : `https://${url}`
}