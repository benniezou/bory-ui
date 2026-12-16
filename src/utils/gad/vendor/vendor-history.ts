import type {
  VendorHistoryItem,
  VendorStatus,
  VendorStatusHistoryItem
} from '@/types/gad/vendor/vendor'

/**
 * 服务商状态变更派生（GAD-FE-04.4.7.5）。
 *
 * 后端只有 `/gad/base/provider/{id}/histories`，没有独立状态历史端点。
 * 状态历史 = 历史记录里 `beforeStatus !== afterStatus` 的那些条目。
 *
 * 这里同时负责把历史行翻译成状态历史展示模型（带状态中文名），
 * 让组件不再各自写一套映射。
 */

const STATUS_NAMES: Record<VendorStatus, string> = {
  ACTIVE: '启用',
  SUSPENDED: '暂停',
  CLOSED: '已关闭'
}

export function vendorStatusName(status?: string | null): string {
  if (!status) return '新建'
  return STATUS_NAMES[status as VendorStatus] ?? status
}

/** 是否是一条状态变更记录：必须至少有一个状态，且前后不同 */
export function isVendorStatusChange(item: VendorHistoryItem): boolean {
  if (!item.beforeStatus && !item.afterStatus) return false
  return item.beforeStatus !== item.afterStatus
}

export function pickVendorStatusChanges(
  rows: VendorHistoryItem[]
): VendorHistoryItem[] {
  return rows.filter(isVendorStatusChange)
}

/**
 * 后端是否按 `historyType=STATUS` 生效过滤。
 * 只要返回行里出现「无状态变化」的记录，就说明后端忽略了该参数。
 */
export function isVendorStatusBackendFiltered(
  rows: VendorHistoryItem[]
): boolean {
  return rows.every(isVendorStatusChange)
}

/** 历史行 → 状态历史展示行；没有 beforeStatus 的视为新建 */
export function toVendorStatusHistoryItem(
  item: VendorHistoryItem
): VendorStatusHistoryItem {
  const toStatus = item.afterStatus ?? item.beforeStatus ?? ''
  return {
    id: item.id,
    fromStatus: item.beforeStatus,
    fromStatusName: vendorStatusName(item.beforeStatus),
    toStatus,
    toStatusName: vendorStatusName(toStatus),
    reason: item.reason,
    operatorId: item.operatorId,
    operatorName: item.operatorName,
    operatedAt: item.operatedAt
  }
}
