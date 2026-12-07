/**
 * 界面密度档位 —— 与右上角「界面密度」及布局设置联动
 *
 * 写入 html[data-density]，density.scss 据此切换
 * 表格行高 / 表单间距 / 菜单行高 / 页面骨架与状态印章尺寸。
 * 字号不在本档位内，仍由「字体大小」的 --erp-font-* 控制。
 */
export type Density = 'compact' | 'standard' | 'loose'

export function normalizeDensity(value: string): Density {
  return value === 'compact' || value === 'loose' ? value : 'standard'
}

export function applyDensity(value: string): void {
  document.documentElement.dataset.density = normalizeDensity(value)
}
