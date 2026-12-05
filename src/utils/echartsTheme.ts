// =============================================================
// echartsTheme.ts —— 让 canvas 图表跟随 ERP 深浅主题
// ECharts 渲染在 <canvas> 上，CSS 选择器无法作用到画布内部，
// 这里统一从 :root / html.dark 的计算样式读取设计令牌，
// 业务侧只需把返回值塞进 option，切换主题后重建图表即可。
// =============================================================

import { mixHexColors } from './theme'

interface TokenFallback {
  '--erp-accent': string
  '--erp-success': string
  '--erp-warning': string
  '--erp-danger': string
  '--erp-heading': string
  '--erp-code': string
  '--erp-text-1': string
  '--erp-text-2': string
  '--erp-text-3': string
  '--erp-surface': string
  '--erp-border': string
  '--erp-border-strong': string
}

const FONT_SANS = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", sans-serif'

// 与 tokens.scss 保持一致的兜底值（仅在 CSS 变量尚未挂载时生效）
const FALLBACK: Record<'light' | 'dark', TokenFallback> = {
  light: {
    '--erp-accent': '#1D4ED8',
    '--erp-success': '#059669',
    '--erp-warning': '#D97706',
    '--erp-danger': '#DC2626',
    '--erp-heading': '#0F172A',
    '--erp-code': '#1E3A8A',
    '--erp-text-1': '#0F172A',
    '--erp-text-2': '#334155',
    '--erp-text-3': '#64748B',
    '--erp-surface': '#FFFFFF',
    '--erp-border': '#CBD5E1',
    '--erp-border-strong': '#94A3B8'
  },
  dark: {
    '--erp-accent': '#60A5FA',
    '--erp-success': '#34D399',
    '--erp-warning': '#FBBF24',
    '--erp-danger': '#F87171',
    '--erp-heading': '#F1F5F9',
    '--erp-code': '#93C5FD',
    '--erp-text-1': '#E2E8F0',
    '--erp-text-2': '#CBD5E1',
    '--erp-text-3': '#94A3B8',
    '--erp-surface': '#111C2E',
    '--erp-border': '#334155',
    '--erp-border-strong': '#475569'
  }
}

export interface ChartPalette {
  dark: boolean
  fontFamily: string
  /** 分类色板：主色打头，其余取语义色，深浅主题自动柔化 */
  series: string[]
  /** 正文 / 标签 */
  text: string
  /** 主要文字、仪表盘数值 */
  textStrong: string
  /** 标题 */
  heading: string
  /** 弱化文字、坐标轴刻度 */
  muted: string
  surface: string
  border: string
  borderStrong: string
  accent: string
  danger: string
  tooltip: { backgroundColor: string; borderColor: string; textStyle: { color: string } }
}

/** 读取当前主题下图表所需的全部颜色令牌 */
export function readChartPalette(): ChartPalette {
  const dark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  const fb = FALLBACK[dark ? 'dark' : 'light']
  const style = typeof document !== 'undefined' ? getComputedStyle(document.documentElement) : null
  const read = (name: keyof TokenFallback): string => style?.getPropertyValue(name).trim() || fb[name]

  const accent = read('--erp-accent')
  const surface = read('--erp-surface')
  const border = read('--erp-border')
  const textStrong = read('--erp-text-1')
  const muted = read('--erp-text-3')
  const code = read('--erp-code')

  // 分类色板前 6 位全部取主色系与中性色，保证常规类别不出现告警语义；
  // 语义色仅作末位补充（数据类别超过 6 项时才会用到）
  const blend = (color: string, t: number) => mixHexColors(color, surface, t)

  return {
    dark,
    fontFamily: FONT_SANS,
    series: [
      accent,
      code,
      blend(accent, 0.42),
      blend(code, 0.35),
      muted,
      read('--erp-border-strong'),
      read('--erp-success'),
      read('--erp-warning')
    ],
    text: read('--erp-text-2'),
    textStrong,
    heading: read('--erp-heading'),
    muted,
    surface,
    border,
    borderStrong: read('--erp-border-strong'),
    accent,
    danger: read('--erp-danger'),
    tooltip: {
      backgroundColor: surface,
      borderColor: border,
      textStyle: { color: textStrong }
    }
  }
}