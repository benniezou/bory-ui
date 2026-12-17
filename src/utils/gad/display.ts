/**
 * GAD 通用展示函数（GAD-FE-04.4.7.5）。
 *
 * 只放跨模块一致的格式化口径：时间、动作标签色。
 * 业务状态文案仍留在各自模块（服务商三态、办公场所四态口径不同，不能硬合并）。
 */

export type GadTagType = 'info' | 'success' | 'warning' | 'danger'

/** 后端时间可能是 ISO 带 T/Z，统一成 yyyy-MM-dd HH:mm:ss */
export function formatGadDateTime(value?: string | null): string {
  if (!value) return '—'
  return value.replace('T', ' ').replace(/(\+|Z).*$/, '').slice(0, 19)
}

const ACTION_TAG_TYPES: Record<string, GadTagType> = {
  CREATED: 'info',
  UPDATED: 'info',
  ACTIVATED: 'success',
  SUSPENDED: 'warning',
  CLOSED: 'danger'
}

/** 历史动作 → 标签色；未知动作按普通处理，不猜成成功 */
export function gadActionTagType(actionType?: string | null): GadTagType {
  if (!actionType) return 'info'
  return ACTION_TAG_TYPES[actionType] ?? 'info'
}
