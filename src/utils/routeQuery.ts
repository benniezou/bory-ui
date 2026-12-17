export function safeParseQuery(value?: string | null): Record<string, unknown> {
  if (!value) {
    return {}
  }
  try {
    const parsed: unknown = JSON.parse(value)
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
  } catch {
    // 非法路由参数使用空对象，避免渲染/跳转中断
  }
  return {}
}
