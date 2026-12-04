/**
 * 全局字号档位 —— 与右上角「字体大小」设置（SizeSelect：较大 / 默认 / 稍小）联动
 *
 * 实现方式：把档位值写入 html 根节点的 --erp-font-* CSS 变量，
 * tokens.scss 的 $font-base/$font-sm/$font-xs 及 Element Plus 的
 * --el-font-size-* 全部引用该变量，因此查询条件框、表格、按钮、导航
 * 等全站文字会同步缩放。
 *
 * 档位映射（base / sm / xs）：
 *   较大  15px / 13px   / 12px
 *   默认  13px / 12px   / 11.5px
 *   稍小  12px / 11.5px / 11px
 */
export interface FontSizeTokens {
  base: string
  sm: string
  xs: string
}

const FONT_SIZE_MAP: Record<string, FontSizeTokens> = {
  large: { base: '15px', sm: '13px', xs: '12px' },
  default: { base: '13px', sm: '12px', xs: '11.5px' },
  small: { base: '12px', sm: '11.5px', xs: '11px' }
}

export function applyFontSize(size: string): void {
  const font = FONT_SIZE_MAP[size] || FONT_SIZE_MAP.default
  const root = document.documentElement
  root.style.setProperty('--erp-font-base', font.base)
  root.style.setProperty('--erp-font-sm', font.sm)
  root.style.setProperty('--erp-font-xs', font.xs)
}