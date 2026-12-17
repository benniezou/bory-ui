/**
 * 数据调度 · 常用调度周期预设
 *
 * value 为 Quartz 6 位 cron(含秒)；'' 表示不自动调度(仅手动执行)；'CUSTOM' 表示自定义手填。
 * 向导选择器、卡片友好标签、提交前轻量校验均从此模块共享，保证一致性。
 */
export interface CronPreset {
  label: string
  value: string
}

export const CRON_PRESETS: CronPreset[] = [
  { label: '不自动调度(仅手动执行)', value: '' },
  { label: '每 5 分钟', value: '0 0/5 * * * ?' },
  { label: '每 10 分钟', value: '0 0/10 * * * ?' },
  { label: '每 30 分钟', value: '0 0/30 * * * ?' },
  { label: '每小时整点', value: '0 0 * * * ?' },
  { label: '每天 01:30', value: '0 30 1 * * ?' },
  { label: '每天 02:00', value: '0 0 2 * * ?' },
  { label: '每天 08:00', value: '0 0 8 * * ?' },
  { label: '每周一 03:00', value: '0 0 3 ? * MON' },
  { label: '每月 1 号 05:00', value: '0 0 5 1 * ?' },
  { label: '自定义 cron…', value: 'CUSTOM' }
]

/** 把 cron 表达式转为友好中文标签：命中预设用标签，否则原样返回；空返回占位文案 */
export function cronLabel(cron?: string | null): string {
  if (!cron) return '未设自动调度'
  const hit = CRON_PRESETS.find(p => p.value === cron)
  return hit ? hit.label : cron
}

/**
 * 轻量校验自定义 Quartz cron：段数为 6~7 且仅含合法字符。
 * 用于提交前的即时提示(最终有效性仍以后端 checkCronExpressionIsValid 为准)。
 */
export function isLikelyValidCron(cron?: string | null): boolean {
  if (!cron) return false
  const trimmed = cron.trim()
  const parts = trimmed.split(/\s+/)
  if (parts.length < 6 || parts.length > 7) return false
  return /^[0-9A-Za-z*/,\-?LW#]+$/.test(trimmed)
}
