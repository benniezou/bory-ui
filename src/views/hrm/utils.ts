/**
 * HRM 视图公共格式化工具
 */

/**
 * 银行账号前端掩码：仅保留末 4 位（如 ****1234）。
 * 后端出参为整体值（V1 原样存储），页面只做掩码展示，不请求明文/尾号接口。
 */
export function maskBankAccount(value?: string | null): string {
  if (!value) return '-'
  if (value.length <= 4) return '****'
  return `****${value.slice(-4)}`
}
