import type { StatusOption, StatusTone } from './types'

/**
 * RuoYi 字典（listClass）→ 工业风状态标签语义
 * 字典可后台维护，因此每次渲染都从 options 现算，不写死枚举值
 */

/** el-tag 类型 → 标签色调 */
const TONE_BY_TAG: Record<string, StatusTone> = {
  success: 'ok',
  warning: 'warn',
  danger: 'bad',
  info: 'mute',
}

/** primary 及其它未知类型统一走 info（蓝色） */
export function dictToStatusMap(options: any[] = []): Record<string, StatusOption> {
  const map: Record<string, StatusOption> = {}
  options.forEach((item) => {
    map[String(item.value)] = {
      text: item.label,
      tone: TONE_BY_TAG[item.elTagType] ?? 'info',
    }
  })
  return map
}