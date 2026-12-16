import type { OfficeLocationHistoryItem } from '@/types/gad/site/office-location'

/**
 * 办公场所历史记录的纯函数判定（GAD-FE-04.4.6.5）。
 *
 * 后端只有 `/gad/base/place/{id}/histories` 一个历史端点，状态历史由
 * `beforeStatus` / `afterStatus` 派生。判定逻辑放在这里，API 层与页面层共用一份，
 * 避免两处各写一套、口径不一致。
 */

/** 是否是一条状态变更记录：必须有前状态或后状态，且两者不同 */
export function isOfficeLocationStatusChange(item: OfficeLocationHistoryItem): boolean {
  if (!item.beforeStatus && !item.afterStatus) return false
  return item.beforeStatus !== item.afterStatus
}

/** 过滤状态变更记录，保持原顺序 */
export function pickOfficeLocationStatusChanges(
  rows: OfficeLocationHistoryItem[]
): OfficeLocationHistoryItem[] {
  return rows.filter(isOfficeLocationStatusChange)
}

/**
 * 后端是否按 `historyType=STATUS` 生效过滤。
 *
 * 判断依据：返回行里只要出现「无状态变化」的记录，就说明后端忽略了该参数，
 * 前端必须自己兜底过滤，并且不能拿后端 total 当状态历史总数。
 */
export function isStatusHistoryBackendFiltered(rows: OfficeLocationHistoryItem[]): boolean {
  return rows.every(isOfficeLocationStatusChange)
}
