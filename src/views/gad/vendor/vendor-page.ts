import type {
  VendorAvailableAction,
  VendorStatus
} from '@/types/gad/vendor/vendor'

/**
 * 服务商页面可单测部分（GAD-FE-04.4.7.3）。
 *
 * 规则只写一份，页面与测试共用：
 * - 权限码与动作码分离：SUSPEND 对应 `gad:base:provider:disable`，不是 `:suspend`；
 * - CLOSED 是终态，任何动作都不放行；
 * - 只看后端 `availableActions`，不按 status 自己推断能不能操作。
 *
 * 与办公场所不同的是：`gad_service_provider` 没有乐观锁列，所以这里没有
 * 「必须拿到 version 才能提交」的门禁。后端补 `version` 列后，
 * 在本文件补一个 `requireVendorVersion` 即可，页面调用点只有一处。
 */

export const VENDOR_ACTION_PERMISSIONS: Record<string, string> = {
  EDIT: 'gad:base:provider:edit',
  ACTIVATE: 'gad:base:provider:edit',
  SUSPEND: 'gad:base:provider:disable',
  CLOSE: 'gad:base:provider:close'
}

export const VENDOR_PAGE_PERMISSIONS = {
  list: 'gad:base:provider:list',
  query: 'gad:base:provider:query',
  add: 'gad:base:provider:add',
  edit: 'gad:base:provider:edit',
  disable: 'gad:base:provider:disable',
  close: 'gad:base:provider:close'
} as const

export interface VendorActionDecision {
  actionCode: string
  permission: string
  hasPermission: boolean
  availableActions: VendorAvailableAction[]
  loading: boolean
  status: VendorStatus
}

export function canRunVendorAction(
  decision: VendorActionDecision
): boolean {
  if (decision.loading) return false
  if (decision.status === 'CLOSED') return false
  if (decision.permission.trim() === '') return false
  if (!decision.hasPermission) return false

  return decision.availableActions.some(
    (item) => item.code === decision.actionCode && item.enabled === true
  )
}

export function vendorActionDisabledReason(
  decision: Omit<VendorActionDecision, 'loading'>
): string {
  if (decision.status === 'CLOSED') return '服务商已关闭，关闭后不可恢复'
  if (!decision.hasPermission) return '当前用户没有该操作权限'
  const entry = decision.availableActions.find((item) => item.code === decision.actionCode)
  if (!entry) return '后端未下发该动作'
  if (!entry.enabled) return entry.disabledReason || '后端未启用该动作'
  return ''
}

/**
 * 公司切换时必须清空的旧公司引用。
 *
 * 供应商、供应商联系人、供应商快照都属于「别家公司」的数据，必须清；
 * 服务商分类、名称、服务范围是用户自己的输入，保留。
 */
export interface VendorCompanyScopedModel {
  supplierId?: string
  supplierContactId?: string
  supplierCode?: string
  supplierName?: string
}

export function clearVendorCompanyScopedIds(
  model: VendorCompanyScopedModel
): void {
  model.supplierId = undefined
  model.supplierContactId = undefined
  model.supplierCode = undefined
  model.supplierName = undefined
}

const STATUS_LABELS: Record<VendorStatus, string> = {
  ACTIVE: '启用',
  SUSPENDED: '暂停',
  CLOSED: '已关闭'
}

const STATUS_TAG_TYPES: Record<VendorStatus, 'info' | 'success' | 'warning' | 'danger'> = {
  ACTIVE: 'success',
  SUSPENDED: 'warning',
  CLOSED: 'danger'
}

/** 未知状态原样返回，不猜一个「启用」糊过去 */
export function vendorStatusLabel(status?: string | null): string {
  if (!status) return '—'
  return STATUS_LABELS[status as VendorStatus] ?? status
}

export function vendorStatusTagType(
  status?: string | null
): 'info' | 'success' | 'warning' | 'danger' {
  if (!status) return 'info'
  return STATUS_TAG_TYPES[status as VendorStatus] ?? 'info'
}

/**
 * 供应商展示口径：GAD 只持有 supplierId，编码/名称来自供应商模块快照。
 * 快照缺失时明确显示「供应商 <id>」，绝不编造名称。
 */
export function vendorSupplierText(row: {
  supplierId?: string
  supplierCode?: string
  supplierName?: string
}): string {
  if (row.supplierName) {
    return row.supplierCode ? `${row.supplierCode} ${row.supplierName}` : row.supplierName
  }
  if (row.supplierId) return `供应商 ${row.supplierId}`
  return '—'
}

/** 服务范围/区域联合展示，两个字段都空时给占位符 */
export function vendorScopeText(row: {
  serviceScope?: string
  serviceArea?: string
}): string {
  const parts = [row.serviceArea, row.serviceScope].filter(
    (item): item is string => typeof item === 'string' && item.trim() !== ''
  )
  return parts.length === 0 ? '—' : parts.join(' · ')
}

/**
 * 合同有效期文本（GAD-FE-04.4.7.7）。
 *
 * 合同模块两套命名并存：`effectiveFrom/effectiveTo` 与 `startDate/endDate`。
 * 组件里各写一遍容易一边改一边漏，收在这里并有单测兜底。
 */
export function vendorContractDateRange(row: {
  effectiveFrom?: string
  effectiveTo?: string
  startDate?: string
  endDate?: string
}): string {
  const from = row.effectiveFrom || row.startDate
  const to = row.effectiveTo || row.endDate
  if (!from && !to) return '—'
  return `${from ?? '—'} ~ ${to ?? '—'}`
}

/**
 * 合同金额展示：后端给的是十进制字符串，这里只做拼接，绝不转 number。
 * 金额参与任何算术都应交给后端或专业 decimal 库。
 */
export function vendorContractAmountText(row: {
  currencyCode?: string
  contractAmount?: string
}): string {
  const amount = (row.contractAmount ?? '').trim()
  if (amount === '') return '—'
  const currency = (row.currencyCode ?? '').trim()
  return currency === '' ? amount : `${currency} ${amount}`
}

/**
 * 联系人启用状态文案。
 * 主表没有 active 列，`undefined` 只能显示「—」，不能默认「已停用」。
 */
export function vendorContactActiveText(active?: boolean): string {
  if (active === true) return '有效'
  if (active === false) return '已停用'
  return '—'
}

export function vendorContactActiveTagType(
  active?: boolean
): 'success' | 'info' | 'warning' {
  if (active === true) return 'success'
  if (active === false) return 'info'
  return 'warning'
}
