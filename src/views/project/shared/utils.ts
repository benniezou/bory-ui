import type { PmProject } from '@/types/api/pm/project'

/** 字典值 → 显示名；未命中时回退原值 */
export function dictLabel(options: any, value?: string | number | null): string {
  if (value === undefined || value === null || value === '') return '-'
  const hit = (options || []).find((item: any) => String(item.value) === String(value))
  return hit ? hit.label : String(value)
}

/** 金额千分位（两位小数）；空值显示 '-' */
export function fmtMoney(value?: number | string | null): string {
  if (value === undefined || value === null || value === '') return '-'
  const num = Number(value)
  if (Number.isNaN(num)) return '-'
  return num.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

/** 数字保留 n 位，空值回退 0 */
export function fmtNum(value?: number | string | null, digits = 2): string {
  const num = Number(value ?? 0)
  if (Number.isNaN(num)) return (0).toFixed(digits)
  return num.toFixed(digits)
}

/** 百分比取整显示 */
export function fmtPercent(value?: number | string | null): string {
  const num = Number(value ?? 0)
  if (Number.isNaN(num)) return '0%'
  return `${Math.round(num)}%`
}

/** 今天（yyyy-MM-dd，本地时区） */
export function todayStr(): string {
  const now = new Date()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${m}-${d}`
}

/** 'yyyy-MM-dd HH:mm:ss' → 'yyyy-MM-dd'；兼容纯日期 */
export function toDateText(value?: string | null): string {
  if (!value) return '-'
  return value.length >= 10 ? value.slice(0, 10) : value
}

/** 项目显示名：编号 - 名称 */
export function projectLabel(project?: PmProject | null): string {
  if (!project) return '-'
  return [project.projectNo, project.projectName].filter(Boolean).join(' - ') || '-'
}

/** 进行中且已过计划结束日视为延期 */
export function isProjectDelayed(project?: PmProject | null): boolean {
  if (!project) return false
  if (project.status !== 'ACTIVE') return false
  if (!project.planEndDate) return false
  return project.planEndDate.slice(0, 10) < todayStr()
}

/** 统一的时间戳解析：'yyyy-MM-dd HH:mm' 或 'yyyy-MM-dd' → 毫秒 */
export function parseTime(value?: string | null): number {
  if (!value) return NaN
  const text = value.length === 16 ? `${value}:00` : value
  return new Date(text.replace(/-/g, '/')).getTime()
}
